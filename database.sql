CREATE DATABASE IF NOT EXISTS virtual_photobooth
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE virtual_photobooth;

CREATE TABLE IF NOT EXISTS invites (
  id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_key_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invite_photos (
  invite_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  side ENUM('host', 'bestie') NOT NULL,
  frame_number TINYINT UNSIGNED NOT NULL,
  mime_type VARCHAR(32) NOT NULL DEFAULT 'image/jpeg',
  photo_data MEDIUMBLOB NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (invite_id, side, frame_number),
  CONSTRAINT fk_invite_photos_invite
    FOREIGN KEY (invite_id) REFERENCES invites (id)
    ON DELETE CASCADE,
  CONSTRAINT chk_invite_photos_frame
    CHECK (frame_number BETWEEN 1 AND 4)
) ENGINE=InnoDB;
