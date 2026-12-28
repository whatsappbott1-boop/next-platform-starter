#!/usr/bin/env bash
# First certificate for edge mode. Needs DNS for PSE_DOMAIN to point here and port 80 to be reachable.
. "$(dirname "$0")/lib.sh"
domain=$(env_value PSE_DOMAIN); email=$(env_value PSE_ACME_EMAIL)
[ "$(env_value PSE_MODE)" = edge ] || die "Only needed with PSE_MODE=edge."
if docker run --rm -v pawn-shop-empire_letsencrypt:/le alpine test -e "/le/renewal/$domain.conf"; then say "A real certificate already exists."; exit 0; fi
# nginx cannot start without a certificate, and certbot needs nginx: begin with a self-signed one.
docker run --rm -v pawn-shop-empire_letsencrypt:/le --entrypoint sh certbot/certbot -c "mkdir -p /le/live/$domain && openssl req -x509 -nodes -newkey rsa:2048 -days 2 -subj /CN=$domain -keyout /le/live/$domain/privkey.pem -out /le/live/$domain/fullchain.pem 2>/dev/null"
[ "${1:-}" = --self-signed ] && { say "Self-signed placeholder created."; exit 0; }
compose up -d nginx
docker run --rm -v pawn-shop-empire_letsencrypt:/etc/letsencrypt --entrypoint rm certbot/certbot -rf "/etc/letsencrypt/live/$domain"
docker run --rm -v pawn-shop-empire_letsencrypt:/etc/letsencrypt -v pawn-shop-empire_acme:/var/www/acme certbot/certbot certonly --webroot -w /var/www/acme -d "$domain" --email "$email" --agree-tos --no-eff-email
compose exec nginx nginx -s reload
say "Certificate installed for $domain."
