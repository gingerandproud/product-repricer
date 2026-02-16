<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$path = __DIR__ . '/../data/products.json';

function read_json_file(string $path): array {
  if (!file_exists($path)) return ["version" => 1, "products" => []];
  $raw = file_get_contents($path);
  if ($raw === false || trim($raw) === '') return ["version" => 1, "products" => []];
  $data = json_decode($raw, true);
  if (!is_array($data)) return ["version" => 1, "products" => []];
  if (!isset($data["products"]) || !is_array($data["products"])) $data["products"] = [];
  if (!isset($data["version"])) $data["version"] = 1;
  return $data;
}

function write_json_file_atomic(string $path, array $data): bool {
  $dir = dirname($path);
  if (!is_dir($dir)) return false;

  $tmp = tempnam($dir, 'tmp_');
  if ($tmp === false) return false;

  $json = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if ($json === false) { @unlink($tmp); return false; }

  $fp = fopen($tmp, 'wb');
  if ($fp === false) { @unlink($tmp); return false; }
  if (!flock($fp, LOCK_EX)) { fclose($fp); @unlink($tmp); return false; }

  fwrite($fp, $json);
  fflush($fp);
  flock($fp, LOCK_UN);
  fclose($fp);

  return rename($tmp, $path);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
  echo json_encode(read_json_file($path), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
  exit;
}

if ($method === 'POST') {
  $raw = file_get_contents('php://input');
  $incoming = json_decode($raw ?: '', true);

  if (!is_array($incoming) || !isset($incoming["products"]) || !is_array($incoming["products"])) {
    http_response_code(400);
    echo json_encode(["error" => "Invalid payload"]);
    exit;
  }

  $products = [];
  foreach ($incoming["products"] as $p) {
    if (!is_array($p)) continue;

    $id = isset($p["id"]) ? (string)$p["id"] : "";
    $code = isset($p["code"]) ? trim((string)$p["code"]) : "";
    $name = isset($p["name"]) ? trim((string)$p["name"]) : "";
    $rrpExVat = isset($p["rrpExVat"]) ? (float)$p["rrpExVat"] : null;

    if ($id === "" || $code === "" || $name === "" || $rrpExVat === null) continue;
    if ($rrpExVat < 0) continue;

    $products[] = [
      "id" => $id,
      "code" => $code,
      "name" => $name,
      "rrpExVat" => $rrpExVat,
      "updatedAt" => date('c')
    ];
  }

  $data = ["version" => 1, "products" => $products];

  if (!write_json_file_atomic($path, $data)) {
    http_response_code(500);
    echo json_encode(["error" => "Write failed"]);
    exit;
  }

  echo json_encode(["ok" => true]);
  exit;
}

http_response_code(405);
echo json_encode(["error" => "Method not allowed"]);
