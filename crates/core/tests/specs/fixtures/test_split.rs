use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol, SymbolKind};

use crate::support::{build_edge, build_snapshot, build_symbol};

pub const PAGE: &str = "ts:web/src/orders/OrdersPage.tsx:OrdersPage";

pub const FORMAT: &str = "ts:web/src/orders/format.ts:formatOrder";

pub const PAGE_TEST: &str = "ts:web/src/orders/OrdersPage.test.tsx:(file)";

pub const DISCOUNT: &str = "cs:Shop:M:Shop.Pricing.DiscountRule.Compute(System.Decimal)";

pub const DISCOUNT_TEST: &str = "cs:Shop.Tests:M:Shop.Tests.OrderTests.Discount";

pub const CLOCK: &str = "cs:Shop:M:Shop.Time.IClock.get_Now";

pub const FAKE_CLOCK: &str = "cs:Shop.Tests:M:Shop.Tests.FixedClock.get_Now";

pub fn build_located(id: &str, path: &str, kind: SymbolKind) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    path.clone_into(&mut symbol.location.path);
    symbol.kind = kind;

    symbol
}

pub fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

pub fn build_shop() -> Snapshot {
    let symbols = vec![
        build_located(PAGE, "web/src/orders/OrdersPage.tsx", SymbolKind::Component),
        build_located(FORMAT, "web/src/orders/format.ts", SymbolKind::Function),
        build_located(
            PAGE_TEST,
            "web/src/orders/OrdersPage.test.tsx",
            SymbolKind::Function,
        ),
        build_located(DISCOUNT, "Shop/Pricing/DiscountRule.cs", SymbolKind::Method),
        build_located(
            DISCOUNT_TEST,
            "Shop.Tests/OrderTests.cs",
            SymbolKind::Method,
        ),
    ];
    let edges = vec![
        build_edge(PAGE_TEST, PAGE, EdgeKind::Renders),
        build_edge(PAGE, FORMAT, EdgeKind::Calls),
        build_edge(DISCOUNT_TEST, DISCOUNT, EdgeKind::Calls),
        build_edge(CLOCK, FAKE_CLOCK, EdgeKind::Implements),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![
        build_project("web/tsconfig.json", None),
        build_project("Shop/Shop.csproj", Some("Shop")),
        build_project("Shop.Tests/Shop.Tests.csproj", Some("Shop.Tests")),
    ];

    snapshot
}
