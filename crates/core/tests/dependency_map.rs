mod support;

use digua_core::schema::{
    BoundaryCheck, BoundaryConfig, BoundaryConfigStatus, BoundaryRule, Edge, EdgeKind,
    ExternalCall, ExternalCallKind, NamespaceRule, NamespaceRuleMode, ProjectEntry, ProjectStatus,
    Snapshot, Symbol,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{
    DependencyEdge, DependencyLevel, DependencyMap, SystemUseKind,
};
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};
use support::{build_db_access, build_edge, build_snapshot, build_symbol};

const API_GET: &str = "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get";
const API_LIST: &str = "cs:Ims.Api:M:Ims.Api.Orders.OrderController.List";
const API_STARTUP: &str = "cs:Ims.Api:M:Ims.Api.Startup.Configure";
const SERVICE_LOAD: &str = "cs:Ims.Service:M:Ims.Service.Orders.OrderService.Load";
const SERVICE_PRICE: &str = "cs:Ims.Service:M:Ims.Service.Pricing.PriceService.Compute";
const CORE_FIND: &str = "cs:Ims.Core:M:Ims.Core.Orders.IOrderStore.Find";
const CORE_RULE: &str = "cs:Ims.Core:M:Ims.Core.Rules.OrderRule.Check";
const STORE_FIND: &str = "cs:Ims.Infrastructure:M:Ims.Infrastructure.Data.OrderStore.Find";
const BACKEND_PROJECTS: [&str; 4] = ["Ims.Api", "Ims.Service", "Ims.Core", "Ims.Infrastructure"];

fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

fn build_backend(edges: Vec<Edge>) -> Snapshot {
    let symbols = [
        API_GET,
        API_LIST,
        API_STARTUP,
        SERVICE_LOAD,
        SERVICE_PRICE,
        CORE_FIND,
        CORE_RULE,
        STORE_FIND,
    ]
    .into_iter()
    .map(|id| build_symbol(id, "same"))
    .collect();
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = BACKEND_PROJECTS
        .iter()
        .map(|name| build_project(&format!("{name}/{name}.csproj"), Some(name)))
        .collect();

    snapshot
}

fn build_layered_backend() -> Snapshot {
    build_backend(build_layered_edges())
}

fn build_layered_edges() -> Vec<Edge> {
    vec![
        build_edge(API_GET, SERVICE_LOAD, EdgeKind::Calls),
        build_edge(API_LIST, SERVICE_LOAD, EdgeKind::Calls),
        build_edge(API_STARTUP, STORE_FIND, EdgeKind::Calls),
        build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls),
        build_edge(SERVICE_LOAD, SERVICE_PRICE, EdgeKind::Calls),
        build_edge(CORE_FIND, STORE_FIND, EdgeKind::Implements),
    ]
}

fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}

fn build_map(snapshot: &Snapshot) -> DependencyMap {
    build_view(snapshot)
        .architecture
        .map_or_else(DependencyMap::default, |architecture| {
            architecture.dependencies
        })
}

fn find_edge<'level>(
    level: &'level DependencyLevel,
    from: &str,
    to: &str,
) -> Option<&'level DependencyEdge> {
    level
        .edges
        .iter()
        .find(|edge| edge.from == from && edge.to == to)
}

fn describe_edges(level: &DependencyLevel) -> Vec<String> {
    level
        .edges
        .iter()
        .map(|edge| format!("{} > {} ({})", edge.from, edge.to, edge.count))
        .collect()
}

fn list_ranks(level: &DependencyLevel) -> Vec<(String, usize)> {
    level
        .units
        .iter()
        .map(|unit| (unit.id.clone(), unit.rank))
        .collect()
}

#[test]
fn project_edges_count_every_head_edge_between_their_classes() {
    let map = build_map(&build_layered_backend());
    let root = map.find_level(None).unwrap();
    let api_to_service = find_edge(root, "backend:Ims.Api", "backend:Ims.Service").unwrap();

    assert_eq!(api_to_service.count, 2);
    assert_eq!(api_to_service.kinds.get(&SystemUseKind::Calls), Some(&2));
    assert_eq!(
        describe_edges(root),
        [
            "backend:Ims.Api > backend:Ims.Infrastructure (1)",
            "backend:Ims.Api > backend:Ims.Service (2)",
            "backend:Ims.Infrastructure > backend:Ims.Core (1)",
            "backend:Ims.Service > backend:Ims.Core (1)",
        ]
    );
}

#[test]
fn project_counts_its_classes() {
    let map = build_map(&build_layered_backend());
    let class_counts: Vec<(String, usize)> = map
        .units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| (unit.name.clone(), unit.class_count))
        .collect();

    assert_eq!(
        class_counts,
        [
            ("Ims.Api".to_owned(), 2),
            ("Ims.Core".to_owned(), 2),
            ("Ims.Infrastructure".to_owned(), 1),
            ("Ims.Service".to_owned(), 2),
        ]
    );
}

#[test]
fn implementation_points_from_the_implementing_project_to_the_interface() {
    let map = build_map(&build_layered_backend());
    let root = map.find_level(None).unwrap();
    let implementation = find_edge(root, "backend:Ims.Infrastructure", "backend:Ims.Core").unwrap();

    assert_eq!(
        implementation.kinds.get(&SystemUseKind::Implements),
        Some(&1)
    );
    assert_eq!(
        find_edge(root, "backend:Ims.Core", "backend:Ims.Infrastructure"),
        None
    );
}

#[test]
fn used_projects_rank_below_the_projects_using_them() {
    let map = build_map(&build_layered_backend());

    assert_eq!(
        list_ranks(map.find_level(None).unwrap()),
        [
            ("backend:Ims.Api".to_owned(), 0),
            ("backend:Ims.Core".to_owned(), 2),
            ("backend:Ims.Infrastructure".to_owned(), 1),
            ("backend:Ims.Service".to_owned(), 1),
        ]
    );
}

#[test]
fn two_projects_using_each_other_form_a_cycle() {
    let mut edges = build_layered_edges();

    edges.push(build_edge(CORE_RULE, SERVICE_PRICE, EdgeKind::Calls));

    let map = build_map(&build_backend(edges));
    let root = map.find_level(None).unwrap();
    let in_cycle: Vec<String> = root
        .edges
        .iter()
        .filter(|edge| edge.in_cycle)
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect();

    assert_eq!(root.cycles, [["backend:Ims.Core", "backend:Ims.Service"]]);
    assert_eq!(
        in_cycle,
        [
            "backend:Ims.Core > backend:Ims.Service",
            "backend:Ims.Service > backend:Ims.Core",
        ]
    );
}

#[test]
fn three_projects_in_a_ring_form_one_cycle_and_the_rest_stay_outside_it() {
    let mut edges: Vec<Edge> = build_layered_edges()
        .into_iter()
        .filter(|edge| edge.from != API_STARTUP)
        .collect();

    edges.push(build_edge(CORE_RULE, API_LIST, EdgeKind::Calls));

    let map = build_map(&build_backend(edges));
    let root = map.find_level(None).unwrap();
    let infrastructure_to_core =
        find_edge(root, "backend:Ims.Infrastructure", "backend:Ims.Core").unwrap();
    let cycle_numbers: Vec<Option<usize>> = root.units.iter().map(|unit| unit.cycle).collect();

    assert_eq!(
        root.cycles,
        [["backend:Ims.Api", "backend:Ims.Core", "backend:Ims.Service"]]
    );
    assert_eq!(cycle_numbers, [Some(0), Some(0), None, Some(0)]);
    assert!(!infrastructure_to_core.in_cycle);
}

#[test]
fn inside_a_project_the_other_end_is_lifted_to_its_project() {
    let map = build_map(&build_layered_backend());
    let service = map.find_level(Some("backend:Ims.Service")).unwrap();

    assert_eq!(
        describe_edges(service),
        [
            "backend:Ims.Api > backend:Ims.Service/Orders (2)",
            "backend:Ims.Service/Orders > backend:Ims.Core (1)",
            "backend:Ims.Service/Orders > backend:Ims.Service/Pricing (1)",
        ]
    );
    assert_eq!(
        list_ranks(service),
        [
            ("backend:Ims.Service/Orders".to_owned(), 0),
            ("backend:Ims.Service/Pricing".to_owned(), 1),
        ]
    );
}

#[test]
fn inside_a_namespace_each_class_is_a_unit() {
    let map = build_map(&build_layered_backend());
    let orders = map.find_level(Some("backend:Ims.Service/Orders")).unwrap();

    assert_eq!(
        describe_edges(orders),
        [
            "backend:Ims.Api > cs:Ims.Service.Orders.OrderService (2)",
            "cs:Ims.Service.Orders.OrderService > backend:Ims.Core (1)",
            "cs:Ims.Service.Orders.OrderService > backend:Ims.Service/Pricing (1)",
        ]
    );
}

#[test]
fn classes_have_no_level_of_their_own() {
    let map = build_map(&build_layered_backend());

    assert_eq!(
        map.find_level(Some("cs:Ims.Service.Orders.OrderService")),
        None
    );
}

#[test]
fn tables_and_services_become_external_groups_at_the_bottom() {
    let mut snapshot = build_layered_backend();

    snapshot.db_access = vec![build_db_access(STORE_FIND, "SELECT id FROM orders")];
    snapshot.external_calls = vec![
        build_external_call(SERVICE_LOAD, "payments.example.com", ExternalCallKind::Http),
        build_external_call(SERVICE_PRICE, "Redis", ExternalCallKind::Cache),
    ];

    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();
    let group_ids: Vec<&str> = map
        .externals
        .iter()
        .map(|group| group.id.as_str())
        .collect();

    assert_eq!(group_ids, ["database", "http", "service:Redis"]);
    assert_eq!(
        map.service_groups
            .iter()
            .map(|(card, group)| (card.as_str(), group.as_str()))
            .collect::<Vec<_>>(),
        [
            ("external:Redis", "service:Redis"),
            ("external:payments.example.com", "http")
        ]
    );
    assert_eq!(
        find_edge(root, "backend:Ims.Infrastructure", "database").map(|edge| edge.count),
        Some(1)
    );
    assert_eq!(
        find_edge(root, "backend:Ims.Service", "service:Redis").map(|edge| edge.count),
        Some(1)
    );
}

fn build_external_call(from: &str, service: &str, kind: ExternalCallKind) -> ExternalCall {
    ExternalCall {
        from: from.to_owned(),
        service: service.to_owned(),
        kind,
        target: "call".to_owned(),
        heuristic: false,
        location: None,
    }
}

#[test]
fn services_beyond_the_six_busiest_groups_merge_into_other() {
    let mut snapshot = build_layered_backend();
    let services = ["A", "B", "C", "D", "E", "F", "G", "H"];

    snapshot.external_calls = services
        .iter()
        .map(|service| build_external_call(SERVICE_LOAD, service, ExternalCallKind::Queue))
        .collect();
    snapshot
        .external_calls
        .push(build_external_call(API_GET, "A", ExternalCallKind::Queue));

    let map = build_map(&snapshot);
    let other = map
        .externals
        .iter()
        .find(|group| group.id == "other")
        .unwrap();
    let group_ids: Vec<&str> = map
        .externals
        .iter()
        .map(|group| group.id.as_str())
        .collect();

    assert_eq!(
        group_ids,
        [
            "service:A",
            "service:B",
            "service:C",
            "service:D",
            "service:E",
            "service:F",
            "other"
        ]
    );
    assert_eq!(other.members, ["G", "H"]);
    assert_eq!(
        map.service_groups.get("external:G").map(String::as_str),
        Some("other")
    );
    assert_eq!(
        map.service_groups.get("external:A").map(String::as_str),
        Some("service:A")
    );
    assert_eq!(
        find_edge(
            map.find_level(None).unwrap(),
            "backend:Ims.Service",
            "other"
        )
        .map(|edge| edge.count),
        Some(2)
    );
}

#[test]
fn one_service_left_over_keeps_its_own_group() {
    let mut snapshot = build_layered_backend();

    snapshot.external_calls = ["A", "B", "C", "D", "E", "F", "G"]
        .iter()
        .map(|service| build_external_call(SERVICE_LOAD, service, ExternalCallKind::Queue))
        .collect();

    let map = build_map(&snapshot);

    assert!(map.externals.iter().all(|group| group.id != "other"));
    assert_eq!(map.externals.len(), 7);
}

fn build_frontend(project_paths: &[&str], edges: &[(&str, &str)]) -> Snapshot {
    let symbol_ids: std::collections::BTreeSet<&str> =
        edges.iter().flat_map(|(from, to)| [*from, *to]).collect();
    let symbols = symbol_ids.into_iter().map(build_frontend_symbol).collect();
    let code_edges = edges
        .iter()
        .map(|(from, to)| build_edge(from, to, EdgeKind::Calls))
        .collect();
    let mut snapshot = build_snapshot(symbols, code_edges);

    snapshot.projects = project_paths
        .iter()
        .map(|path| build_project(path, None))
        .collect();

    snapshot
}

fn build_frontend_symbol(id: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");
    let file_id = id.rsplit_once(':').map_or(id, |(file_id, _)| file_id);

    file_id
        .trim_start_matches("ts:")
        .clone_into(&mut symbol.location.path);

    symbol
}

fn describe_marked_edges(
    level: &DependencyLevel,
    is_marked: fn(&DependencyEdge) -> bool,
) -> Vec<String> {
    level
        .edges
        .iter()
        .filter(|edge| is_marked(edge))
        .map(|edge| format!("{} > {}", edge.from, edge.to))
        .collect()
}

fn list_root_units(map: &DependencyMap) -> Vec<String> {
    map.units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| format!("{} {:?} {}", unit.id, unit.kind, unit.class_count))
        .collect()
}

#[test]
fn frontend_units_are_the_first_folders_below_src_and_root_files_stay_off_the_map() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            ("ts:web/src/main.tsx:main", "ts:web/src/pages/Home.tsx:Home"),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/features/orders/OrderList.tsx:OrderList",
            ),
            (
                "ts:web/src/features/orders/OrderList.tsx:OrderList",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/features/cart/Cart.tsx:Cart",
                "ts:web/src/api/client.ts:send",
            ),
        ],
    );
    let map = build_map(&snapshot);

    assert_eq!(
        list_root_units(&map),
        [
            "frontend:api Folder 1",
            "frontend:features Folder 2",
            "frontend:pages Folder 1",
        ]
    );
    assert_eq!(
        describe_edges(map.find_level(None).unwrap()),
        [
            "frontend:features > frontend:api (2)",
            "frontend:pages > frontend:features (1)",
        ]
    );
    assert_eq!(map.skipped_root_files, 1);
    assert_eq!(
        describe_edges(map.find_level(Some("frontend:features")).unwrap()),
        [
            "frontend:features/cart > frontend:api (1)",
            "frontend:features/orders > frontend:api (1)",
            "frontend:pages > frontend:features/orders (1)",
        ]
    );
}

#[test]
fn several_frontend_packages_each_come_before_their_folders() {
    let snapshot = build_frontend(
        &["apps/admin/tsconfig.json", "apps/shop/tsconfig.json"],
        &[
            (
                "ts:apps/admin/src/pages/Users.tsx:Users",
                "ts:apps/admin/src/api/users.ts:load",
            ),
            (
                "ts:apps/shop/src/pages/Cart.tsx:Cart",
                "ts:apps/shop/src/api/cart.ts:load",
            ),
        ],
    );
    let map = build_map(&snapshot);

    assert_eq!(
        list_root_units(&map),
        ["frontend:admin Package 2", "frontend:shop Package 2"]
    );
    assert_eq!(
        describe_edges(map.find_level(Some("frontend:admin")).unwrap()),
        ["frontend:admin/pages > frontend:admin/api (1)"]
    );
}

#[test]
fn services_of_one_product_share_a_group_named_by_the_product() {
    let mut snapshot = build_layered_backend();

    snapshot.external_calls = vec![
        build_external_call(
            SERVICE_LOAD,
            "Elasticsearch shop-orders",
            ExternalCallKind::Search,
        ),
        build_external_call(
            SERVICE_PRICE,
            "Elasticsearch legacy-orders",
            ExternalCallKind::Search,
        ),
        build_external_call(STORE_FIND, "Azure Blob", ExternalCallKind::Storage),
    ];

    let map = build_map(&snapshot);
    let groups: Vec<(String, Vec<String>, usize)> = map
        .externals
        .iter()
        .map(|group| (group.name.clone(), group.members.clone(), group.count))
        .collect();

    assert_eq!(
        groups,
        [
            (
                "Elasticsearch".to_owned(),
                vec![
                    "Elasticsearch legacy-orders".to_owned(),
                    "Elasticsearch shop-orders".to_owned()
                ],
                2
            ),
            ("Azure".to_owned(), vec!["Azure Blob".to_owned()], 1),
        ]
    );
}

#[test]
fn edge_that_skips_a_layer_stays_on_the_map_as_a_plain_edge() {
    let mut edges = build_layered_edges();

    edges.push(build_edge(API_GET, CORE_RULE, EdgeKind::Calls));

    let map = build_map(&build_backend(edges));
    let skip = find_edge(
        map.find_level(None).unwrap(),
        "backend:Ims.Api",
        "backend:Ims.Core",
    )
    .unwrap();

    assert!(!skip.in_cycle);
    assert!(!skip.violation);
}

#[test]
fn edges_inside_a_cycle_are_marked_and_the_edge_leaving_it_stays_plain() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/forms/Form.tsx:Form",
            ),
            (
                "ts:web/src/forms/Form.tsx:Form",
                "ts:web/src/pages/Home.tsx:Home",
            ),
            (
                "ts:web/src/forms/Form.tsx:Form",
                "ts:web/src/hooks/useForm.ts:use",
            ),
            (
                "ts:web/src/hooks/useForm.ts:use",
                "ts:web/src/lib/http.ts:send",
            ),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/lib/http.ts:send",
            ),
        ],
    );
    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();

    assert!(find_edge(root, "frontend:pages", "frontend:lib").is_some());
    assert_eq!(
        describe_marked_edges(root, |edge| edge.in_cycle),
        [
            "frontend:forms > frontend:pages",
            "frontend:pages > frontend:forms"
        ]
    );
}

#[test]
fn unit_that_no_edge_touches_is_isolated() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/styles/theme.ts:theme",
                "ts:web/src/styles/tokens.ts:tokens",
            ),
        ],
    );
    let map = build_map(&snapshot);
    let isolated: Vec<&str> = map
        .find_level(None)
        .unwrap()
        .units
        .iter()
        .filter(|unit| unit.isolated)
        .map(|unit| unit.id.as_str())
        .collect();

    assert_eq!(isolated, ["frontend:styles"]);
}

fn list_isolated(level: &DependencyLevel) -> Vec<&str> {
    level
        .units
        .iter()
        .filter(|unit| unit.isolated)
        .map(|unit| unit.id.as_str())
        .collect()
}

#[test]
fn unit_linked_only_to_units_outside_its_level_is_isolated() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/features/orders/List.tsx:List",
                "ts:web/src/features/billing/Total.tsx:Total",
            ),
            (
                "ts:web/src/features/help/Help.tsx:Help",
                "ts:web/src/lib/http.ts:send",
            ),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/features/help/Help.tsx:Help",
            ),
        ],
    );
    let map = build_map(&snapshot);
    let features = map.find_level(Some("frontend:features")).unwrap();

    assert_eq!(list_isolated(features), ["frontend:features/help"]);
    assert_eq!(
        list_isolated(map.find_level(None).unwrap()),
        [] as [&str; 0]
    );
}

#[test]
fn unit_linked_only_to_a_database_on_the_top_level_is_isolated() {
    let mut snapshot = build_backend(vec![build_edge(API_GET, SERVICE_LOAD, EdgeKind::Calls)]);

    snapshot.db_access = vec![build_db_access(CORE_RULE, "SELECT id FROM rules")];

    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();

    assert!(find_edge(root, "backend:Ims.Core", "database").is_some());
    assert_eq!(
        list_isolated(root),
        ["backend:Ims.Core", "backend:Ims.Infrastructure"]
    );
}

#[test]
fn test_folders_and_test_files_stay_off_the_map_and_are_counted() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/test/render.tsx:render",
                "ts:web/src/pages/Home.tsx:Home",
            ),
            ("ts:web/e2e/home.ts:visit", "ts:web/src/api/client.ts:send"),
            (
                "ts:web/src/pages/Home.test.tsx:spec",
                "ts:web/src/pages/Home.tsx:Home",
            ),
        ],
    );
    let map = build_map(&snapshot);

    assert_eq!(
        list_root_units(&map),
        ["frontend:api Folder 1", "frontend:pages Folder 1"]
    );
    assert_eq!(
        describe_edges(map.find_level(None).unwrap()),
        ["frontend:pages > frontend:api (1)"]
    );
    assert_eq!(map.skipped_test_classes, 3);
}

#[test]
fn backend_test_projects_stay_off_the_map() {
    let test_run = "cs:Ims.Api.Tests:M:Ims.Api.Tests.OrderTests.Run";
    let mut snapshot = build_layered_backend();

    snapshot.symbols.push(build_symbol(test_run, "same"));
    snapshot
        .edges
        .push(build_edge(test_run, API_GET, EdgeKind::Calls));
    snapshot.projects.push(build_project(
        "Ims.Api.Tests/Ims.Api.Tests.csproj",
        Some("Ims.Api.Tests"),
    ));

    let map = build_map(&snapshot);
    let root_names: Vec<&str> = map
        .units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| unit.name.as_str())
        .collect();

    assert_eq!(
        root_names,
        ["Ims.Api", "Ims.Core", "Ims.Infrastructure", "Ims.Service"]
    );
    assert_eq!(map.skipped_test_classes, 1);
}

#[test]
fn ranks_restart_in_each_region() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/api/client.ts:send",
                "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get",
            ),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get",
            ),
        ],
    );
    let mut backend = build_layered_backend();

    backend.symbols.extend(snapshot.symbols);
    backend.edges.extend(snapshot.edges);
    backend.projects.extend(snapshot.projects);

    let map = build_map(&backend);
    let root = map.find_level(None).unwrap();
    let ranks = list_ranks(root);

    assert!(
        ranks.contains(&("backend:Ims.Api".to_owned(), 0)),
        "{ranks:?}"
    );
    assert!(
        ranks.contains(&("frontend:pages".to_owned(), 0)),
        "{ranks:?}"
    );
}

const BUTTON: &str = "ts:web/src/components/Button.tsx:Button";
const TABLE: &str = "ts:web/src/components/Table.tsx:Table";
const ORDER: &str = "ts:web/src/model/order.ts:order";
const PRICE: &str = "ts:web/src/model/price.ts:price";

fn create_rule(name: &str, checks: &[(&str, &str, bool)]) -> BoundaryRule {
    BoundaryRule {
        name: name.to_owned(),
        comment: None,
        checks: checks
            .iter()
            .map(|(from, to, violation)| BoundaryCheck {
                from: (*from).to_owned(),
                to: (*to).to_owned(),
                violation: *violation,
            })
            .collect(),
        namespaces: None,
    }
}

fn build_ruled_frontend(rules: Vec<BoundaryRule>) -> Snapshot {
    let mut snapshot = build_frontend(&["web/tsconfig.json"], &[(BUTTON, ORDER), (TABLE, PRICE)]);

    snapshot.boundary_configs = vec![BoundaryConfig {
        tool: "dependency-cruiser".to_owned(),
        path: "web/.dependency-cruiser.cjs".to_owned(),
        status: BoundaryConfigStatus::Read,
        reason: None,
        rules,
        skipped_rules: Vec::new(),
    }];

    snapshot
}

fn find_components_to_model(map: &DependencyMap) -> Option<DependencyEdge> {
    let root = map.find_level(None)?;

    find_edge(root, "frontend:components", "frontend:model").cloned()
}

#[test]
fn a_line_is_guarded_only_when_a_rule_checks_every_file_pair_under_it() {
    let button_only = create_rule(
        "components-layer",
        &[(
            "web/src/components/Button.tsx",
            "web/src/model/order.ts",
            false,
        )],
    );
    let table_only = create_rule(
        "table-to-price",
        &[(
            "web/src/components/Table.tsx",
            "web/src/model/price.ts",
            false,
        )],
    );
    let half_checked = build_map(&build_ruled_frontend(vec![button_only.clone()]));
    let fully_checked = build_map(&build_ruled_frontend(vec![button_only, table_only]));

    assert!(
        find_components_to_model(&half_checked)
            .unwrap()
            .rules
            .is_empty()
    );
    assert_eq!(
        find_components_to_model(&fully_checked).unwrap().rules,
        [0, 1].into_iter().collect()
    );
    assert_eq!(fully_checked.boundary_rules[1].name, "table-to-price");
}

#[test]
fn one_violating_file_pair_marks_the_line_and_names_the_broken_rule() {
    let rule = create_rule(
        "components-not-model",
        &[
            (
                "web/src/components/Button.tsx",
                "web/src/model/order.ts",
                true,
            ),
            (
                "web/src/components/Table.tsx",
                "web/src/model/price.ts",
                false,
            ),
        ],
    );
    let map = build_map(&build_ruled_frontend(vec![rule]));
    let edge = find_components_to_model(&map).unwrap();

    assert!(edge.violation);
    assert_eq!(edge.violated_rules, [0].into_iter().collect());
}

#[test]
fn a_line_without_any_rule_is_neither_guarded_nor_a_violation() {
    let map = build_map(&build_ruled_frontend(Vec::new()));
    let edge = find_components_to_model(&map).unwrap();

    assert!(edge.rules.is_empty());
    assert!(!edge.violation);
}

fn build_referencing_backend(references: &[(&str, &[&str])]) -> Snapshot {
    let mut snapshot = build_layered_backend();

    for project in &mut snapshot.projects {
        let listed = references
            .iter()
            .find(|(assembly, _)| project.assembly.as_deref() == Some(*assembly));

        project.references = listed.map_or_else(Vec::new, |(_, targets)| {
            targets.iter().map(|target| (*target).to_owned()).collect()
        });
    }

    snapshot
}

fn describe_edge_rules(map: &DependencyMap, edge: &DependencyEdge) -> Vec<String> {
    edge.rules
        .iter()
        .map(|index| &map.boundary_rules[*index])
        .map(|rule| format!("{} {}", rule.tool, rule.config))
        .collect()
}

#[test]
fn a_line_between_projects_is_guarded_by_the_project_reference_it_compiles_through() {
    let map = build_map(&build_referencing_backend(&[
        ("Ims.Api", &["Ims.Service"]),
        ("Ims.Service", &["Ims.Core"]),
    ]));
    let root = map.find_level(None).unwrap();
    let api_to_service = find_edge(root, "backend:Ims.Api", "backend:Ims.Service").unwrap();
    let service_to_core = find_edge(root, "backend:Ims.Service", "backend:Ims.Core").unwrap();

    assert_eq!(
        describe_edge_rules(&map, api_to_service),
        ["ProjectReference Ims.Api/Ims.Api.csproj"]
    );
    assert_eq!(
        describe_edge_rules(&map, service_to_core),
        ["ProjectReference Ims.Service/Ims.Service.csproj"]
    );
    assert!(!api_to_service.violation);
}

#[test]
fn a_line_to_a_project_missing_from_the_references_is_not_guarded() {
    let map = build_map(&build_referencing_backend(&[("Ims.Api", &["Ims.Service"])]));
    let root = map.find_level(None).unwrap();
    let api_to_infrastructure =
        find_edge(root, "backend:Ims.Api", "backend:Ims.Infrastructure").unwrap();

    assert!(api_to_infrastructure.rules.is_empty());
}

#[test]
fn a_line_between_folders_of_one_project_is_not_guarded_by_its_references() {
    let map = build_map(&build_referencing_backend(&[(
        "Ims.Service",
        &["Ims.Core", "Ims.Service"],
    )]));
    let service = map.find_level(Some("backend:Ims.Service")).unwrap();
    let orders_to_pricing = find_edge(
        service,
        "backend:Ims.Service/Orders",
        "backend:Ims.Service/Pricing",
    )
    .unwrap();

    assert!(orders_to_pricing.rules.is_empty());
}

fn build_namespace_ruled_backend(mode: NamespaceRuleMode, from: &[&str], to: &[&str]) -> Snapshot {
    let mut snapshot = build_layered_backend();
    let rule = BoundaryRule {
        name: "OrderRules.Orders_StayApart".to_owned(),
        comment: None,
        checks: Vec::new(),
        namespaces: Some(NamespaceRule {
            mode,
            from: from.iter().map(|name| (*name).to_owned()).collect(),
            to: to.iter().map(|name| (*name).to_owned()).collect(),
        }),
    };

    snapshot.boundary_configs = vec![BoundaryConfig {
        tool: "ArchUnitNET".to_owned(),
        path: "Ims.Tests/OrderRules.cs".to_owned(),
        status: BoundaryConfigStatus::Read,
        reason: None,
        rules: vec![rule],
        skipped_rules: Vec::new(),
    }];

    snapshot
}

fn find_service_edge<'map>(map: &'map DependencyMap, to: &str) -> Option<&'map DependencyEdge> {
    let service = map.find_level(Some("backend:Ims.Service"))?;

    find_edge(service, "backend:Ims.Service/Orders", to)
}

#[test]
fn a_forbid_rule_checks_the_line_to_its_target_namespace_and_marks_the_use_as_a_violation() {
    let map = build_map(&build_namespace_ruled_backend(
        NamespaceRuleMode::Forbid,
        &["Ims.Service.Orders"],
        &["Ims.Service.Pricing"],
    ));
    let orders_to_pricing = find_service_edge(&map, "backend:Ims.Service/Pricing").unwrap();

    assert_eq!(orders_to_pricing.rules, [0].into_iter().collect());
    assert!(orders_to_pricing.violation);
    assert_eq!(map.boundary_rules[0].tool, "ArchUnitNET");
}

#[test]
fn a_forbid_rule_does_not_check_a_line_to_a_namespace_it_does_not_name() {
    let map = build_map(&build_namespace_ruled_backend(
        NamespaceRuleMode::Forbid,
        &["Ims.Service.Orders"],
        &["Ims.Core.Rules"],
    ));
    let orders_to_pricing = find_service_edge(&map, "backend:Ims.Service/Pricing").unwrap();

    assert!(orders_to_pricing.rules.is_empty());
    assert!(!orders_to_pricing.violation);
}

#[test]
fn an_only_rule_checks_every_line_from_its_namespace_and_flags_targets_outside_the_list() {
    let map = build_map(&build_namespace_ruled_backend(
        NamespaceRuleMode::Only,
        &["Ims.Service.Orders"],
        &["Ims.Service.Pricing"],
    ));
    let orders_to_pricing = find_service_edge(&map, "backend:Ims.Service/Pricing").unwrap();
    let orders_to_core = find_service_edge(&map, "backend:Ims.Core").unwrap();

    assert_eq!(orders_to_pricing.rules, [0].into_iter().collect());
    assert!(!orders_to_pricing.violation);
    assert_eq!(orders_to_core.rules, [0].into_iter().collect());
    assert!(orders_to_core.violation);
}
