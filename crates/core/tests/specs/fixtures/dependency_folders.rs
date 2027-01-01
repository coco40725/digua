use digua_core::schema::{
    EdgeKind, ProjectEntry, ProjectStatus, Snapshot, SourceLocation, Symbol, SymbolKind,
    TypeDeclaration, TypeDeclarationKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{DependencyMap, DependencyUnit};
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support::{build_edge, build_snapshot, build_symbol};

pub const SUBMIT: &str = "cs:Ims.Core:M:Ims.Core.Forms.FormInstance.Submit";

pub const NEXT: &str = "cs:Ims.Core:M:Ims.Core.Forms.FlowStep.Next";

pub const READ: &str = "cs:Ims.Core:M:Ims.Core.Forms.FieldSchema.Read";

pub const CELL_TEXT: &str = "cs:Ims.Core:P:Ims.Core.Forms.CellValue.Text";

pub const LEGACY_RUN: &str = "cs:Ims.Core:M:Ims.Core.Forms.Legacy.Old.Run";

pub const ASKS: &str = "cs:Ims.Core:M:Ims.Core.Forms.Judge.<G>$AB12.Asks(Ims.Core.Forms.CellValue)";

pub const FORMS: &str = "backend:Ims.Core/Forms";

pub fn build_located(id: &str, name: &str, path: &str, kind: SymbolKind) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    name.clone_into(&mut symbol.name);
    path.clone_into(&mut symbol.location.path);
    symbol.kind = kind;

    symbol
}

pub fn build_declaration(
    type_path: &str,
    kind: TypeDeclarationKind,
    path: &str,
) -> TypeDeclaration {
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

pub fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

pub fn build_forms() -> Snapshot {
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

pub fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}

pub fn build_map(snapshot: &Snapshot) -> DependencyMap {
    build_view(snapshot)
        .architecture
        .map_or_default(|architecture| architecture.dependencies)
}

pub fn find_unit<'map>(map: &'map DependencyMap, id: &str) -> Option<&'map DependencyUnit> {
    map.units.iter().find(|unit| unit.id == id)
}

pub fn list_level_names(map: &DependencyMap, scope: &str) -> Vec<String> {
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

pub const PAGE: &str = "ts:web/src/eform/guideRoller/pages/Page.tsx:Page";

pub const USE_ROLL: &str = "ts:web/src/eform/guideRoller/hooks/useRoll.ts:useRoll";

pub const MODEL: &str = "ts:web/src/eform/guideRoller/model/deep/only/Model.ts:load";

pub const SHELL: &str = "ts:web/src/eform/Shell.tsx:Shell";

pub const SOLO: &str = "ts:web/src/solo/inner/File.ts:run";

pub fn build_frontend() -> Snapshot {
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
