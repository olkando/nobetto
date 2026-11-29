FROM php:8.3-apache
RUN apt-get update && apt-get install -y --no-install-recommends libzip-dev \
 && docker-php-ext-install zip && rm -rf /var/lib/apt/lists/*
RUN a2enmod headers && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY public/ /var/www/nobetto/public/
COPY sunucu/ /var/www/nobetto/sunucu/
RUN mkdir -p /var/www/nobetto/veri \
 && chown www-data:www-data /var/www/nobetto/veri && chmod 700 /var/www/nobetto/veri \
 && sed -ri 's!/var/www/html!/var/www/nobetto/public!g' /etc/apache2/sites-available/*.conf \
 && printf '<Directory /var/www/nobetto/public>\n  AllowOverride All\n  Require all granted\n  CGIPassAuth On\n</Directory>\n' > /etc/apache2/conf-available/nobetto.conf \
 && a2enconf nobetto
