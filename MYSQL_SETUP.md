# MySQL sharing setup

The shared invite uses PHP and MySQL. Live Server on port 5500 serves static files only and cannot run the PHP API.

## Run locally with XAMPP

1. In the XAMPP Control Panel, start **Apache** and **MySQL**.
2. Open `http://localhost/phpmyadmin/` and import `database.sql`.
3. If your MySQL account is not the XAMPP default (`root` with no password), set `PHOTOBOOTH_DB_HOST`, `PHOTOBOOTH_DB_NAME`, `PHOTOBOOTH_DB_USER`, and `PHOTOBOOTH_DB_PASSWORD`, or update `api/config.php`.
4. Open the app through Apache at `http://localhost/virtual%20photobooth/`, not through Live Server.
5. Fill your four frames and send the generated invite URL. The URL includes a random invite code; opening it loads the host photos from MySQL. The bestie photos sync back to the host page while it is open.

The owner key stays in this browser and is not included in the bestie link. Anyone with the invite link can view its photos and add the bestie half.

## Share with someone outside your computer

`localhost` and `127.0.0.1` only resolve on the computer that opened them. For a long-distance bestie, deploy this folder to a public PHP host, configure that host's MySQL connection, import `database.sql`, and use the public HTTPS URL to create and send the invite. Do not expose the XAMPP MySQL service directly to the internet.
