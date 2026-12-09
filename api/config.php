<?php
declare(strict_types=1);

return [
    'host' => getenv('PHOTOBOOTH_DB_HOST') ?: '127.0.0.1',
    'database' => getenv('PHOTOBOOTH_DB_NAME') ?: 'virtual_photobooth',
    'username' => getenv('PHOTOBOOTH_DB_USER') ?: 'root',
    'password' => getenv('PHOTOBOOTH_DB_PASSWORD') ?: '',
];
