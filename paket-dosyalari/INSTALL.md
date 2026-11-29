# Installing Nobetto

A self-hosted board that answers "who is on call?". PHP + SQLite, no database server. Turkish guides are in the other files of this folder.

## Requirements

- PHP 8.1+ with `pdo_sqlite`, `sqlite3`, `curl`, `mbstring`, `openssl` (`zip` and `simplexml` to import .xlsx files)
- SQLite 3.24+
- Apache, nginx, IIS or Docker; HTTPS (required for Microsoft sign-in)
- A scheduled task running `sunucu/gorev.php` every 10 minutes

Folders: `public/` is the web root and the only folder to publish. `sunucu/` (server code) and `veri/` (database, writable by the web server) stay next to it, outside the web root.

## Quick install on an existing server (`/nobetto`)

From the unzipped package:

```bash
sudo bash kur.sh --deneme     # dry run, changes nothing
sudo bash kur.sh              # installs at http://server/nobetto/
```

Options: `--yol /other-path`, `--adres https://server-name`. It only adds files and one web server configuration; it does not upgrade PHP or edit other sites, and stops when unsure.

- Own https name with a company (wildcard) certificate: `sudo bash /opt/nobetto/kur.sh sertifika --ad oncall.company.com --pfx company.pfx` (or `--crt fullchain.crt --anahtar private.key`). The certificate is installed from the command line on purpose: the web application never handles your private key.
- Update: `sudo bash /opt/nobetto/kur.sh guncelle` (or `--paket Nobetto.zip` without internet access)
- Check: `kur.sh denetle` · Remove (data kept): `kur.sh kaldir`

## Docker

```bash
docker compose up -d --build
docker compose exec nobetto cat /var/www/nobetto/veri/kurulum-kodu.txt   # setup code, after opening the site once
```

The app listens on `127.0.0.1:8080`. Put an HTTPS reverse proxy in front of it that keeps the `Host` header and sends `X-Forwarded-Proto: https`.

## Linux (Apache)

```bash
# Ubuntu / Debian
sudo apt install -y apache2 libapache2-mod-php php-sqlite3 php-curl php-mbstring php-zip php-xml unzip
sudo unzip Nobetto-*.zip -d /opt && sudo mv /opt/Nobetto-*/ /opt/nobetto
sudo chmod -R u=rwX,go=rX /opt/nobetto
sudo chown -R www-data:www-data /opt/nobetto/veri && sudo chmod 700 /opt/nobetto/veri

# certificate to /etc/nobetto/sertifika.crt and sertifika.key, then:
sudo cp /opt/nobetto/apache-nobetto.conf /etc/apache2/sites-available/nobetto.conf
sudo sed -i 's/nobet.sirket.com/oncall.example.com/g' /etc/apache2/sites-available/nobetto.conf
sudo a2enmod ssl headers && sudo a2ensite nobetto && sudo systemctl restart apache2

sudo cp /opt/nobetto/cron-nobetto /etc/cron.d/nobetto && sudo chmod 644 /etc/cron.d/nobetto
sudo -u www-data php /opt/nobetto/sunucu/kontrol.php https://oncall.example.com
```

On Red Hat family systems the web user is `apache`, the packages are `httpd mod_ssl php php-pdo php-mbstring php-pecl-zip php-xml`, and with SELinux the `veri` folder needs the `httpd_sys_rw_content_t` context. An nginx example is in KURULUM-LINUX.md; IIS steps are in KURULUM-WINDOWS.md.

## First run

Open the site. The **first-time setup** screen asks for a setup code, which the server writes to `veri/kurulum-kodu.txt`:

```bash
sudo cat /opt/nobetto/veri/kurulum-kodu.txt
```

Choose the language, organisation name and time zone, and create the administrator account. Everything else (logo, link preview image, e-mail, Teams, holidays, wall screen, API key, Microsoft sign-in) is set in **Manage**.

## Setting up all teams at once

**Manage › Import › Team template**: download the empty Excel file and send it to your teams. Each team fills in its name, systems, people (e-mail, phone, role, order) and handover. Select all returned files together, check the preview and confirm. Leads do not need to sign in first; if they later sign in with Microsoft they are recognised by e-mail.

## Microsoft 365 sign-in (optional)

1. Entra admin center › App registrations › New registration (single tenant). Redirect URI (Web): the address shown under **Manage › Sign-in**.
2. Create a client secret and copy its **Value**.
3. API permissions › Microsoft Graph › Application: `User.Read.All`, `GroupMember.Read.All`; grant admin consent.
4. Enter the IDs and secret under **Manage › Sign-in**, test the connection, then add the OU or group whose members are team leads.

## Read-only API

```bash
curl -H "Authorization: Bearer KEY" "https://oncall.example.com/api.php?is=nobet&ekip=vpn"
```

## Updating

`sudo bash /opt/nobetto/kur.sh guncelle`. By hand: run `yedek.php` (backup), replace `public/` and `sunucu/` with the new package, keep `veri/`.
