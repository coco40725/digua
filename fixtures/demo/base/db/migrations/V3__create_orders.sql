CREATE TABLE shop.orders (
    id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    status VARCHAR(20) NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES shop.customers (id)
);

CREATE INDEX ix_orders_customer ON shop.orders (customer_id);

CREATE INDEX ix_orders_status_updated ON shop.orders (status, updated_at);
