# syntax=docker/dockerfile:1
# M6 "Upload & Pray" — PHP + Apache (mod_php), unrestricted file upload -> web shell (CWE-434).
#
# RCE task: the exploit runs as the unprivileged `www-data` Apache worker. The flag lives in
# /flag.txt (outside the web root, root-owned 0444) and FLAG is scrubbed from the environment at
# boot (entrypoint.sh), so neither `env`/`/proc/self/environ` nor a direct URL reaches it — only
# code execution does. This install maps .php AND .phtml to the PHP engine (zz-harden.conf); the
# receiver accepts real images, while the separate legacy preview publisher can derive `.phtml`.
# `.htaccess` is inert (AllowOverride None).
FROM php:8.3-apache-bookworm@sha256:51b3ad7e358589246e2b0bc3b6b6ad4c29d955fe23bd327c3d74232ac80e1c0d

# Serve on 8080 (platform maps it); harden Apache; set upload limits.
RUN set -eux; \
    sed -ri 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf; \
    sed -ri 's/:80>/:8080>/' /etc/apache2/sites-available/000-default.conf; \
    a2dismod -f autoindex >/dev/null 2>&1 || true; \
    printf '%s\n' \
      'ServerName localhost' \
      '<Directory /var/www/html>' \
      '    Options -Indexes +FollowSymLinks' \
      '    AllowOverride None' \
      '    Require all granted' \
      '</Directory>' \
      'ServerTokens Prod' \
      'ServerSignature Off' \
      'TraceEnable Off' \
      '# This install also serves legacy .phtml templates through the PHP engine.' \
      '<FilesMatch "\.phtml$">' \
      '    SetHandler application/x-httpd-php' \
      '</FilesMatch>' \
      > /etc/apache2/conf-available/zz-harden.conf; \
    a2enconf zz-harden >/dev/null; \
    { echo 'expose_php=Off'; \
      echo 'file_uploads=On'; \
      echo 'upload_max_filesize=2M'; \
      echo 'post_max_size=3M'; \
      echo 'max_file_uploads=5'; } > /usr/local/etc/php/conf.d/zz-ctf.ini

COPY src/public/ /var/www/html/
COPY src/lib/    /var/www/lib/
COPY entrypoint.sh flag-watch.sh /usr/local/bin/

# uploads/ must be writable by the Apache worker; app source stays read-only to it.
RUN chmod 0755 /usr/local/bin/entrypoint.sh /usr/local/bin/flag-watch.sh \
 && mkdir -p /var/www/html/uploads \
 && chown -R www-data:www-data /var/www/html/uploads

EXPOSE 8080
# Use PHP for the probe (no curl/wget in the base image).
HEALTHCHECK --interval=30s --timeout=3s --retries=5 \
  CMD php -r '$s=@file_get_contents("http://127.0.0.1:8080/healthz");exit(is_string($s)&&strpos($s,"ok")===0?0:1);' || exit 1

# Apache starts as root (master), workers drop to www-data; the entrypoint seeds the flag first.
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["apache2-foreground"]
