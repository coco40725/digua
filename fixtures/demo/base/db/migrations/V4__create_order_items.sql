CREATE TABLE shop.order_items (
    id BIGINT NOT NULL,
    order_id BIGINT NOT NULL,
    sku VARCHAR(40) NOT NULL,
    quantity INT NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES shop.orders (id),
    CONSTRAINT fk_order_items_product FOREIGN KEY (sku) REFERENCES shop.products (sku)
);

CREATE INDEX ix_order_items_order ON shop.order_items (order_id);
