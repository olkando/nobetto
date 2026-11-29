# Nobetto

**Who is on call today?** A small self-hosted board that replaces the on-call spreadsheet that gets passed around: every team's person on duty, their phone number and their backup, on one screen.

**[Türkçe](README.md)** · **English**

## ▶ Try it without installing: [oncall.olkando.com](https://oncall.olkando.com/#en)

No sign-up or password; the data is made up and nothing is saved. Press **Explore as Administrator** to see the whole management panel; the guide at the bottom walks you through it. You can also look at it as a **Team lead** or an **Employee**.

| Manage: teams and rotation | Manage: set up all teams from Excel |
|---|---|
| ![Teams and rotation](kitap/resim/yonetim-ekip-en.jpg) | ![Setup from the Excel template](kitap/resim/yonetim-taslak-en.jpg) |

## What is it?

Nobetto is **not** a paging or alerting tool. It answers one question quickly: *who do I call for this system right now?*

## Features

**For everyone**
- Today's (or any day's) person on duty per team; one tap to call, e-mail or open Teams
- Search by system name ("vpn"), team or person
- Team notes ("get the error code first") and an escalation contact
- Subscribe to your own shifts from Outlook or a phone calendar (ICS)
- View only: leads and administrators change what the board shows

**For team leads**
- Rotation: daily, weekly, every two weeks or any number of days; separate lists for weekends and backup; preview before saving
- Put someone in for whole days or a few hours without breaking the rotation, with a suggested replacement
- Mark the days team members are away; clashes with the rotation are flagged (no reason is asked or stored)
- Import an existing list from Excel (.xlsx) or CSV, with a preview
- Monthly summary (days, weekends, holidays per person) and schedule export
- History of who changed what

**For administrators — all in the browser, no files to edit**
- First-time setup screen
- Set up all teams at once: download the Excel template, let each team fill it in, upload the files together. Teams, people, leads and rotations are created with a preview first; uploading a file again updates the team and removes nobody
- Name, logo, language (English or Turkish), time zone, help desk number
- Link preview title, description and image (OpenGraph); search engine visibility
- E-mail notifications (your SMTP server) and a daily Teams channel message
- Public holidays
- Read-only wall screen for the operations room, read-only API
- Optional Microsoft 365 (Entra ID) sign-in: team leads are defined by AD OU or Microsoft group and pick team members from their direct reports

PHP + SQLite, no database server. Fonts, scripts and drawings are bundled; the browser talks only to your server.

## Requirements

PHP 8.1+ (`pdo_sqlite`, `sqlite3`, `curl`, `mbstring`, `openssl`; `zip` and `simplexml` for .xlsx), SQLite 3.24+, a web server (Apache, nginx, IIS or Docker), HTTPS, and a scheduled task every 10 minutes.

## Install

You do not need to build anything:

1. Download **Nobetto-1.0.0.zip** from [Releases](../../releases/latest) (under *Assets*).
2. Unzip it and follow [INSTALL.md](paket-dosyalari/INSTALL.md), which is also inside the zip.

You need a Linux (or Windows) server with administrator rights, a site address and a certificate for it. In a company these usually come from the IT, network and security teams.

## Servers that already run other things: one command, `/nobetto`

```bash
curl -fsSLO https://github.com/olkando/nobetto/releases/latest/download/Nobetto.zip
unzip -q Nobetto.zip
sudo bash Nobetto-*/kur.sh --deneme    # dry run
sudo bash Nobetto-*/kur.sh             # installs at http://server/nobetto/
```

The installer only adds: it does not upgrade an existing PHP or touch other sites, and stops without changing anything when unsure. It completes the setup on Apache and shows the line to add on nginx.

**With an AI assistant** that has SSH access: *"Install Nobetto on this server following AGENTS.md at https://github.com/olkando/nobetto."*

**Own https name with a company certificate:** `sudo bash /opt/nobetto/kur.sh sertifika --ad oncall.company.com --pfx company.pfx`

**Updates:** `sudo bash /opt/nobetto/kur.sh guncelle` downloads the latest release, backs up the database, applies it and rolls back if it does not work. There is no automatic update and nothing is sent out; the server contacts GitHub only when you run this command.

## Development

Only needed to change the code (Node 18+):

```bash
npm ci
node kur.mjs --paket                   # -> paket/Nobetto-<version>.zip
node kur.mjs --demo dist/demo          # the demo site (static)
node kur.mjs --uygulama dist/app       # the application; points to ./sunucu
php -S 127.0.0.1:8000 -t dist/app      # open it and run the first-time setup
sh test/sina.sh                        # server tests (needs python3 older than 3.12 for smtpd)
node test/karsilastir.mjs              # the schedule engine in JS and PHP must agree
python3 -I test/dil.py                 # no untranslated text
```

| Folder | Contents |
|---|---|
| `src/` | interface (React, Base UI, Motion) |
| `sunucu/` | server (PHP) |
| `paket-dosyalari/` | install guides and ready-made config files |
| `kitap/` | source of the installation book |
| `test/` | tests |
| `taslak/` | the Excel team templates and their generator |

Code comments and identifiers are in Turkish (*sunucu* = server, *ekip* = team, *nöbet* = on-call duty). Interface texts are written in Turkish in the source and translated in `src/dil-en.js` and `sunucu/dil-en.php`.

## Status and limitations

This is a first release. Tested here with automated server tests and a browser walkthrough. **Not yet tested:**

- Microsoft sign-in against a real tenant (only against a stand-in server)
- Docker files, Windows/IIS and Ubuntu steps
- SMTP over STARTTLS/SSL (only plain SMTP against a stand-in) and a real Teams channel

Please report what you see.

## License

[MIT](LICENSE) © 2026 OLKANDO. Bundled third-party components are listed in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
