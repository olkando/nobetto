# Instructions for AI assistants installing Nobetto

Türkçe: Bu dosya, "şu depoya git ve Nobetto'yu sunucuya kur" dendiğinde uyulacak talimattır. Kullanıcıyla onun dilinde konuşun.

**Task:** install Nobetto on a Linux server that may already run other products, at `http(s)://SERVER/nobetto/`, using the ready release package and its installer `kur.sh`.

## Rules

1. Only add. Never upgrade or replace PHP, Apache, nginx or any installed package, never edit another site's configuration, never restart the web server, never open firewall ports.
2. Use the release package. Do not build from source on the server.
3. Show the user the dry run and get their approval before changing anything.
4. If `kur.sh` stops (`DURDU / STOPPED`), do not work around it. Report its message and ask the user what to do.
5. Do not read `veri/kurulum-kodu.txt` and do not create accounts. Tell the user the command that shows the code.
6. Never ask the user to paste a private key, a `.pfx` password or any other secret into the chat. `kur.sh` asks for the `.pfx` password on the terminal; the user types it there.
7. With nginx, `kur.sh` only writes a snippet. Ask before editing the user's `server { }` block.

## Install

```bash
cd "$(mktemp -d)"
curl -fsSLO https://github.com/olkando/nobetto/releases/latest/download/Nobetto.zip
curl -fsSLO https://github.com/olkando/nobetto/releases/latest/download/Nobetto.zip.sha256
sha256sum -c Nobetto.zip.sha256
unzip -q Nobetto.zip
sudo bash Nobetto-*/kur.sh --deneme     # dry run: show the output to the user
sudo bash Nobetto-*/kur.sh              # after approval
```

If the server already serves https under a name, add `--adres https://SERVER-NAME`. If `/nobetto` is taken, use `--yol /another-name`.

Afterwards report: the address, the command for the setup code (`sudo cat /opt/nobetto/veri/kurulum-kodu.txt`) and every warning printed. Over plain http, passwords travel unencrypted and Microsoft sign-in does not work; say so.

## Own https name with a company (wildcard) certificate

Ask for the host name (for example `oncall.company.com`, which must resolve to this server) and the path of the certificate file already on the server.

```bash
sudo bash /opt/nobetto/kur.sh sertifika --ad NAME --pfx /path/file.pfx
sudo bash /opt/nobetto/kur.sh sertifika --ad NAME --crt /path/fullchain.crt --anahtar /path/private.key
```

Run the same command again with the new file when the certificate is renewed.

## Update, check, remove

```bash
sudo bash /opt/nobetto/kur.sh guncelle    # downloads the latest release, backs up, applies, rolls back if it fails
sudo bash /opt/nobetto/kur.sh denetle
sudo bash /opt/nobetto/kur.sh kaldir      # only when the user asks; data is kept
```

Servers without access to GitHub: copy `Nobetto.zip` to the server and run `kur.sh guncelle --paket Nobetto.zip`.
