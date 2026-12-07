CREATE TABLE shop.order_audit (
    id BIGINT NOT NULL,
    order_id BIGINT NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    recorded_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_order_audit_order FOREIGN KEY (order_id) REFERENCES shop.orders (id)
);

CREATE INDEX ix_order_audit_order ON shop.order_audit (order_id);
