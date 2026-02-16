<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$path = __DIR__ . '/../data/companies.json';

function read_json_file(string $path): array {
  if (!file_exists($path)) return ["version" => 1, "companies" => []];
  $raw = file_get_contents($path);
  if ($raw === false || trim($raw) === '') return ["version" => 1, "companies" => []];
  $data = json_decode($raw, true);
  if (!is_array($data)) return ["version" => 1, "companies" => []];
  if (!isset($data["companies"]) || !is_array($data["companies"])) $data["companies"] = [];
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

  if (!is_array($incoming) || !isset($incoming["companies"]) || !is_array($incoming["companies"])) {
    http_response_code(400);
    echo json_encode(["error" => "Invalid payload"]);
    exit;
  }

  $companies = [];
  foreach ($incoming["companies"] as $c) {
    if (!is_array($c)) continue;

    $id = isset($c["id"]) ? (string)$c["id"] : "";
    $name = isset($c["name"]) ? trim((string)$c["name"]) : "";

    $vat = isset($c["vatRatePct"]) ? (float)$c["vatRatePct"] : 20.0;
    $buy = isset($c["buyingDiscountPct"]) ? (float)$c["buyingDiscountPct"] : 0.0;
    $sell = isset($c["sellingDiscountPct"]) ? (float)$c["sellingDiscountPct"] : 0.0;

    if ($id === "" || $name === "") continue;
    if ($vat < 0 || $vat > 100) continue;
    if ($buy < 0 || $buy > 100) continue;
    if ($sell < 0 || $sell > 100) continue;

    $companies[] = [
      "id" => $id,
      "name" => $name,
      "vatRatePct" => $vat,
      "buyingDiscountPct" => $buy,
      "sellingDiscountPct" => $sell,
      "updatedAt" => date('c')
    ];
  }

  $data = ["version" => 1, "companies" => $companies];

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
