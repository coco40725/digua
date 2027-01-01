//! 功能：相依地圖
//! 規則：打開一個單元會看到它的下一層；線的另一端在這一層外面時，收成外面那個單元

use crate::fixtures::dependency_map::{
    build_layered_backend, build_map, describe_edges, list_ranks,
};

/// 打開 Service 專案，看到 Orders 和 Pricing；從 Api 來的兩筆引用顯示成 Api 專案連到 Orders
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

/// 再打開 Orders，看到的是一個個類別，Pricing 收成一個單元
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

/// 類別已經是最底層，下面沒有東西可以再打開
#[test]
fn classes_have_no_level_of_their_own() {
    let map = build_map(&build_layered_backend());

    assert_eq!(
        map.find_level(Some("cs:Ims.Service.Orders.OrderService")),
        None
    );
}
