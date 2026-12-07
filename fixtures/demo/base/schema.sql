CREATE TABLE shop.customers (
    id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY ux_customers_email (email)
);

CREATE TABLE shop.products (
    id BIGINT NOT NULL,
    sku VARCHAR(40) NOT NULL,
    name VARCHAR(200) NOT NULL,
    price DECIMAL(12,2) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY ux_products_sku (sku)
);
