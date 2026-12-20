FROM composer:2@sha256:0049ce90b432795bf413a738b073963ada1a689e1a8708104684baafe94586ec AS deps
WORKDIR /build
COPY src/composer.json src/composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-progress --no-scripts --no-plugins --no-autoloader
COPY src/ ./
RUN mkdir -p bootstrap/cache \
    && composer dump-autoload --no-dev --optimize --no-scripts --no-plugins \
    && php artisan package:discover --no-interaction

FROM php:8.4-apache-bookworm@sha256:4920870fe522bc33b79781364545992d5a2c7f2a80ae06ff3ac657c486f2b8fb
WORKDIR /srv/crm
COPY --from=deps /build/ ./
COPY apache.conf /etc/apache2/klyuchnitsa.conf
COPY --chmod=755 entrypoint.sh /usr/local/bin/klyuchnitsa
COPY --chmod=755 flag-init.sh /usr/local/bin/klyuchnitsa-flags
RUN a2enmod headers \
    && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && install -d -o www-data -g www-data -m 700 /var/lib/klyuchnitsa \
    && ln -s /run/klyuchnitsa.flag /flag.txt
ENV APP_ENV=production APP_DEBUG=false LOG_CHANNEL=stderr \
    DB_DATABASE=/var/lib/klyuchnitsa/crm.sqlite LARAVEL_STORAGE_PATH=/tmp/klyuchnitsa
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=4s --start-period=15s \
    CMD curl -fsS http://127.0.0.1:8080/up | grep -qx ok
ENTRYPOINT ["/usr/local/bin/klyuchnitsa-flags"]
CMD ["apache2", "-f", "/etc/apache2/klyuchnitsa.conf", "-D", "FOREGROUND"]
