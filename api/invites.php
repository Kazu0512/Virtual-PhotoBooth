<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const MAX_REQUEST_BYTES = 12_000_000;
const MAX_PHOTO_BYTES = 2_000_000;

function respond(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

function requestBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > MAX_REQUEST_BYTES) {
        respond(413, ['error' => 'The request is too large. Upload fewer or smaller photos.']);
    }

    $body = json_decode($raw, true);
    if (!is_array($body)) {
        respond(400, ['error' => 'The request body must be valid JSON.']);
    }

    return $body;
}

function inviteId(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[a-f0-9]{32}$/', $value)) {
        respond(400, ['error' => 'This invite link is invalid. Ask your bestie to send a new one.']);
    }

    return $value;
}

function decodePhoto(mixed $value): array
{
    if (!is_string($value) || !preg_match('/^data:image\/jpeg;base64,([A-Za-z0-9+\/]+={0,2})$/', $value, $matches)) {
        respond(400, ['error' => 'Photos must be cropped JPEG images. Please crop and try again.']);
    }

    $data = base64_decode($matches[1], true);
    if ($data === false || strlen($data) === 0 || strlen($data) > MAX_PHOTO_BYTES) {
        respond(413, ['error' => 'Each cropped photo must be smaller than 2 MB.']);
    }

    return ['mime_type' => 'image/jpeg', 'photo_data' => $data];
}

function requireInvite(PDO $pdo, string $id): void
{
    $statement = $pdo->prepare('SELECT id FROM invites WHERE id = ?');
    $statement->execute([$id]);
    if (!$statement->fetch()) {
        respond(404, ['error' => 'This invite was not found. Ask your bestie to send a new link.']);
    }
}

function requireOwnerKey(PDO $pdo, string $id, mixed $ownerKey): void
{
    if (!is_string($ownerKey) || !preg_match('/^[a-f0-9]{64}$/', $ownerKey)) {
        respond(403, ['error' => 'Only the person who created this invite can change these photos.']);
    }

    $statement = $pdo->prepare('SELECT owner_key_hash FROM invites WHERE id = ?');
    $statement->execute([$id]);
    $storedHash = $statement->fetchColumn();
    if (!is_string($storedHash) || !hash_equals($storedHash, hash('sha256', $ownerKey))) {
        respond(403, ['error' => 'The invite owner key is invalid.']);
    }
}

function savePhoto(PDO $pdo, string $id, string $side, int $frame, array $photo): void
{
    $statement = $pdo->prepare(
        'INSERT INTO invite_photos (invite_id, side, frame_number, mime_type, photo_data)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), photo_data = VALUES(photo_data)'
    );
    $statement->execute([$id, $side, $frame, $photo['mime_type'], $photo['photo_data']]);
}

$config = require __DIR__ . '/config.php';
$dsn = sprintf(
    'mysql:host=%s;dbname=%s;charset=utf8mb4',
    $config['host'],
    $config['database']
);

try {
    $pdo = new PDO($dsn, $config['username'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
} catch (PDOException $error) {
    error_log('Photobooth database connection failed: ' . $error->getMessage());
    respond(503, ['error' => 'MySQL is unavailable. Start MySQL in XAMPP and import database.sql.']);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $id = inviteId($_GET['id'] ?? null);
    requireInvite($pdo, $id);

    $photos = [
        'host' => array_fill(0, 4, null),
        'bestie' => array_fill(0, 4, null),
    ];
    $statement = $pdo->prepare(
        'SELECT side, frame_number, mime_type, photo_data
         FROM invite_photos
         WHERE invite_id = ?
         ORDER BY side, frame_number'
    );
    $statement->execute([$id]);
    foreach ($statement as $row) {
        $photos[$row['side']][(int) $row['frame_number'] - 1] =
            'data:' . $row['mime_type'] . ';base64,' . base64_encode($row['photo_data']);
    }

    respond(200, ['id' => $id, 'hostPhotos' => $photos['host'], 'bestiePhotos' => $photos['bestie']]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: GET, POST');
    respond(405, ['error' => 'Use GET or POST for invite requests.']);
}

$body = requestBody();
$action = $body['action'] ?? '';

if ($action === 'create') {
    if (!isset($body['photos']) || !is_array($body['photos']) || count($body['photos']) !== 4) {
        respond(400, ['error' => 'Fill all four frames before creating an invite.']);
    }
    $photos = array_map('decodePhoto', $body['photos']);
    $id = bin2hex(random_bytes(16));
    $ownerKey = bin2hex(random_bytes(32));

    try {
        $pdo->beginTransaction();
        $pdo->prepare('INSERT INTO invites (id, owner_key_hash) VALUES (?, ?)')->execute([
            $id,
            hash('sha256', $ownerKey),
        ]);
        foreach ($photos as $index => $photo) {
            savePhoto($pdo, $id, 'host', $index + 1, $photo);
        }
        $pdo->commit();
    } catch (PDOException $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Photobooth invite creation failed: ' . $error->getMessage());
        respond(500, ['error' => 'The invite could not be saved to MySQL. Please try again.']);
    }

    respond(201, ['id' => $id, 'ownerKey' => $ownerKey]);
}

if ($action === 'replace-host-photos') {
    $id = inviteId($body['id'] ?? null);
    requireOwnerKey($pdo, $id, $body['ownerKey'] ?? null);
    if (!isset($body['photos']) || !is_array($body['photos']) || count($body['photos']) !== 4) {
        respond(400, ['error' => 'A complete set of four host photos is required.']);
    }
    $photos = array_map('decodePhoto', $body['photos']);

    try {
        requireInvite($pdo, $id);
        $pdo->beginTransaction();
        $pdo->prepare("DELETE FROM invite_photos WHERE invite_id = ? AND side = 'host'")->execute([$id]);
        foreach ($photos as $index => $photo) {
            savePhoto($pdo, $id, 'host', $index + 1, $photo);
        }
        $pdo->commit();
    } catch (PDOException $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Photobooth host photo update failed: ' . $error->getMessage());
        respond(500, ['error' => 'Your photos could not be updated in MySQL. Please try again.']);
    }

    respond(200, ['saved' => true]);
}

if ($action === 'save-photo') {
    $id = inviteId($body['id'] ?? null);
    $side = $body['side'] ?? '';
    $frame = filter_var($body['frame'] ?? null, FILTER_VALIDATE_INT);
    if (!in_array($side, ['host', 'bestie'], true) || $frame === false || $frame < 1 || $frame > 4) {
        respond(400, ['error' => 'The photo frame details are invalid.']);
    }
    $photo = decodePhoto($body['photo'] ?? null);
    if ($side === 'host') {
        requireOwnerKey($pdo, $id, $body['ownerKey'] ?? null);
    }

    try {
        requireInvite($pdo, $id);
        savePhoto($pdo, $id, $side, $frame, $photo);
    } catch (PDOException $error) {
        error_log('Photobooth photo save failed: ' . $error->getMessage());
        respond(500, ['error' => 'This photo could not be saved to MySQL. Please try again.']);
    }

    respond(200, ['saved' => true]);
}

if ($action === 'clear-side') {
    $id = inviteId($body['id'] ?? null);
    $side = $body['side'] ?? '';
    if (!in_array($side, ['host', 'bestie'], true)) {
        respond(400, ['error' => 'The photo side is invalid.']);
    }
    if ($side === 'host') {
        requireOwnerKey($pdo, $id, $body['ownerKey'] ?? null);
    }

    try {
        requireInvite($pdo, $id);
        $pdo->prepare('DELETE FROM invite_photos WHERE invite_id = ? AND side = ?')->execute([$id, $side]);
    } catch (PDOException $error) {
        error_log('Photobooth photo reset failed: ' . $error->getMessage());
        respond(500, ['error' => 'The photos could not be reset in MySQL. Please try again.']);
    }

    respond(200, ['saved' => true]);
}

respond(400, ['error' => 'The invite action is not supported.']);
