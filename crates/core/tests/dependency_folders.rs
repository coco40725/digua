mod support;

use std::collections::BTreeMap;

use digua_core::schema::{
    EdgeKind, ProjectEntry, ProjectStatus, Snapshot, SourceLocation, Symbol, SymbolKind,
    TypeDeclaration, TypeDeclarationKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{ClassKind, DependencyMap, DependencyUnit};
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};
use support::{build_edge, build_snapshot, build_symbol};

const SUBMIT: &str = "cs:Ims.Core:M:Ims.Core.Forms.FormInstance.Submit";
const NEXT: &str = "cs:Ims.Core:M:Ims.Core.Forms.FlowStep.Next";
const READ: &str = "cs:Ims.Core:M:Ims.Core.Forms.FieldSchema.Read";
const CELL_TEXT: &str = "cs:Ims.Core:P:Ims.Core.Forms.CellValue.Text";
const LEGACY_RUN: &str = "cs:Ims.Core:M:Ims.Core.Forms.Legacy.Old.Run";
const ASKS: &str = "cs:Ims.Core:M:Ims.Core.Forms.Judge.<G>$AB12.Asks(Ims.Core.Forms.CellValue)";
const FORMS: &str = "backend:Ims.Core/Forms";

fn build_located(id: &str, name: &str, path: &str, kind: SymbolKind) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    name.clone_into(&mut symbol.name);
    path.clone_into(&mut symbol.location.path);
    symbol.kind = kind;

    symbol
}

fn build_declaration(type_path: &str, kind: TypeDeclarationKind, path: &str) -> TypeDeclaration {
    TypeDeclaration {
        id: format!("cs:Ims.Core:T:{type_path}"),
        kind,
        name: type_path.rsplit('.').next().unwrap_or(type_path).to_owned(),
        location: SourceLocation {
            path: path.to_owned(),
            start_line: 1,
            end_line: 9,
        },
    }
}

fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

fn build_forms() -> Snapshot {
    let symbols = vec![
        build_located(
            SUBMIT,
            "FormInstance.Submit",
            "Ims.Core/Forms/FormInstanceAggregate/FormInstance.cs",
            SymbolKind::Method,
        ),
        build_located(
            NEXT,
            "FlowStep.Next",
            "Ims.Core/Forms/Flow/FlowStep.cs",
            SymbolKind::Method,
        ),
        build_located(
            READ,
            "FieldSchema.Read",
            "Ims.Core/Forms/Schema/Fields/FieldSchema.cs",
            SymbolKind::Method,
        ),
        build_located(
            LEGACY_RUN,
            "Old.Run",
            "Generated/Old.cs",
            SymbolKind::Method,
        ),
        build_located(
            ASKS,
            "Judge.extension(CellValue).Asks",
            "Ims.Core/Forms/Schema/Fields/Judge.cs",
            SymbolKind::Method,
        ),
    ];
    let edges = vec![
        build_edge(SUBMIT, NEXT, EdgeKind::Calls),
        build_edge(NEXT, READ, EdgeKind::Calls),
        build_edge(READ, SUBMIT, EdgeKind::Calls),
        build_edge(READ, CELL_TEXT, EdgeKind::Calls),
        build_edge(ASKS, CELL_TEXT, EdgeKind::Calls),
        build_edge(LEGACY_RUN, SUBMIT, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![build_project("Ims.Core/Ims.Core.csproj", Some("Ims.Core"))];
    snapshot.type_declarations = vec![
        build_declaration(
            "Ims.Core.Forms.FormInstance",
            TypeDeclarationKind::Class,
            "Ims.Core/Forms/FormInstanceAggregate/FormInstance.cs",
        ),
        build_declaration(
            "Ims.Core.Forms.FlowStep",
            TypeDeclarationKind::Class,
            "Ims.Core/Forms/Flow/FlowStep.cs",
        ),
        build_declaration(
            "Ims.Core.Forms.CellValue",
            TypeDeclarationKind::Record,
            "Ims.Core/Forms/Schema/Fields/CellValue.cs",
        ),
        build_declaration(
            "Ims.Core.Forms.Judge",
            TypeDeclarationKind::Class,
            "Ims.Core/Forms/Schema/Fields/Judge.cs",
        ),
    ];

    snapshot
}

fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}

fn build_map(snapshot: &Snapshot) -> DependencyMap {
    build_view(snapshot)
        .architecture
        .map_or_default(|architecture| architecture.dependencies)
}

fn find_unit<'map>(map: &'map DependencyMap, id: &str) -> Option<&'map DependencyUnit> {
    map.units.iter().find(|unit| unit.id == id)
}

fn list_level_names(map: &DependencyMap, scope: &str) -> Vec<String> {
    let mut names: Vec<String> = map
        .find_level(Some(scope))
        .into_iter()
        .flat_map(|level| &level.units)
        .filter_map(|ranked| find_unit(map, &ranked.id))
        .map(|unit| format!("{} {:?} {}", unit.id, unit.kind, unit.name))
        .collect();

    names.sort();

    names
}

#[test]
fn backend_classes_follow_their_folders_below_one_namespace() {
    let map = build_map(&build_forms());

    assert_eq!(
        list_level_names(&map, FORMS),
        [
            "backend:Ims.Core/Forms/Flow Folder Flow",
            "backend:Ims.Core/Forms/FormInstanceAggregate Folder FormInstanceAggregate",
            "backend:Ims.Core/Forms/Legacy Namespace Legacy",
            "backend:Ims.Core/Forms/Schema/Fields Folder Schema/Fields",
        ]
    );
}

#[test]
fn memberless_record_is_placed_by_its_declaration() {
    let map = build_map(&build_forms());

    assert_eq!(
        find_unit(&map, "cs:Ims.Core.Forms.CellValue")
            .unwrap()
            .parent
            .as_deref(),
        Some("backend:Ims.Core/Forms/Schema/Fields")
    );
}

#[test]
fn class_without_a_location_inside_the_project_falls_back_to_its_namespace() {
    let map = build_map(&build_forms());

    assert_eq!(
        find_unit(&map, "cs:Ims.Core.Forms.Legacy.Old")
            .unwrap()
            .parent
            .as_deref(),
        Some("backend:Ims.Core/Forms/Legacy")
    );
}

#[test]
fn folder_cycle_is_found_on_the_folder_level_and_counted_on_every_ancestor() {
    let map = build_map(&build_forms());
    let forms_level = map.find_level(Some(FORMS)).unwrap();
    let nested_counts: Vec<(String, Option<usize>)> =
        ["backend:Ims.Core", FORMS, "backend:Ims.Core/Forms/Flow"]
            .into_iter()
            .map(|unit_id| {
                (
                    unit_id.to_owned(),
                    find_unit(&map, unit_id).unwrap().nested_cycles,
                )
            })
            .collect();

    assert_eq!(
        forms_level.cycles,
        [[
            "backend:Ims.Core/Forms/Flow",
            "backend:Ims.Core/Forms/FormInstanceAggregate",
            "backend:Ims.Core/Forms/Schema/Fields",
        ]]
    );
    assert_eq!(
        nested_counts,
        [
            ("backend:Ims.Core".to_owned(), Some(1)),
            (FORMS.to_owned(), Some(1)),
            ("backend:Ims.Core/Forms/Flow".to_owned(), None),
        ]
    );
}

#[test]
fn folder_kinds_count_declared_types_below_it() {
    let map = build_map(&build_forms());
    let fields = find_unit(&map, "backend:Ims.Core/Forms/Schema/Fields").unwrap();

    assert_eq!(
        fields.kinds,
        BTreeMap::from([(ClassKind::Class, 1), (ClassKind::Record, 1)])
    );
}

#[test]
fn extension_block_members_land_on_their_static_class() {
    let view = build_view(&build_forms());
    let dependencies = &view.architecture.as_ref().unwrap().dependencies;
    let map = &view.architecture.as_ref().unwrap().map;
    let judge = map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "cs:Ims.Core.Forms.Judge")
        .unwrap();
    let compiler_names: Vec<&str> = dependencies
        .units
        .iter()
        .map(|unit| unit.id.as_str())
        .filter(|unit_id| unit_id.contains("<G>"))
        .collect();

    assert_eq!(judge.members, ["extension(CellValue).Asks"]);
    assert_eq!(compiler_names, Vec::<&str>::new());
}

const PAGE: &str = "ts:web/src/eform/guideRoller/pages/Page.tsx:Page";
const USE_ROLL: &str = "ts:web/src/eform/guideRoller/hooks/useRoll.ts:useRoll";
const MODEL: &str = "ts:web/src/eform/guideRoller/model/deep/only/Model.ts:load";
const SHELL: &str = "ts:web/src/eform/Shell.tsx:Shell";
const SOLO: &str = "ts:web/src/solo/inner/File.ts:run";

fn build_frontend() -> Snapshot {
    let symbols = vec![
        build_located(
            PAGE,
            "Page",
            "web/src/eform/guideRoller/pages/Page.tsx",
            SymbolKind::Component,
        ),
        build_located(
            USE_ROLL,
            "useRoll",
            "web/src/eform/guideRoller/hooks/useRoll.ts",
            SymbolKind::Function,
        ),
        build_located(
            MODEL,
            "load",
            "web/src/eform/guideRoller/model/deep/only/Model.ts",
            SymbolKind::Function,
        ),
        build_located(
            SHELL,
            "Shell",
            "web/src/eform/Shell.tsx",
            SymbolKind::Component,
        ),
        build_located(
            SOLO,
            "run",
            "web/src/solo/inner/File.ts",
            SymbolKind::Function,
        ),
    ];
    let edges = vec![
        build_edge(SHELL, PAGE, EdgeKind::Renders),
        build_edge(PAGE, USE_ROLL, EdgeKind::Calls),
        build_edge(USE_ROLL, MODEL, EdgeKind::Calls),
        build_edge(MODEL, SOLO, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![build_project("web/tsconfig.json", None)];

    snapshot
}

#[test]
fn frontend_folders_go_as_deep_as_the_files_and_single_child_chains_collapse() {
    let map = build_map(&build_frontend());

    assert_eq!(
        list_level_names(&map, "frontend:eform/guideRoller"),
        [
            "frontend:eform/guideRoller/hooks Folder hooks",
            "frontend:eform/guideRoller/model/deep/only Folder model/deep/only",
            "frontend:eform/guideRoller/pages Folder pages",
        ]
    );
    assert_eq!(
        list_level_names(&map, "frontend:eform"),
        [
            "frontend:eform/guideRoller Folder guideRoller",
            "ts:web/src/eform/Shell.tsx Class Shell.tsx",
        ]
    );
}

#[test]
fn first_folder_below_src_never_collapses_into_its_only_child() {
    let map = build_map(&build_frontend());
    let root_ids: Vec<&str> = map
        .units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| unit.id.as_str())
        .collect();

    assert_eq!(root_ids, ["frontend:eform", "frontend:solo"]);
    assert_eq!(
        list_level_names(&map, "frontend:solo"),
        ["frontend:solo/inner Folder inner"]
    );
}

#[test]
fn frontend_folder_kinds_tell_components_hooks_and_functions_apart() {
    let map = build_map(&build_frontend());

    assert_eq!(
        find_unit(&map, "frontend:eform/guideRoller").unwrap().kinds,
        BTreeMap::from([
            (ClassKind::Component, 1),
            (ClassKind::Hook, 1),
            (ClassKind::Function, 1),
        ])
    );
}
