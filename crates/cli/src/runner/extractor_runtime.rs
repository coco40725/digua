/// 跑 extractor 用的程式：C# 的 `.dll` 交給 dotnet，TypeScript 的 `.cjs` 交給 node。
#[derive(Clone, Copy)]
pub enum ExtractorRuntime {
    Dotnet,
    Node,
}

impl ExtractorRuntime {
    pub fn program(self) -> String {
        let (variable, default_program) = match self {
            Self::Dotnet => ("DIGUA_DOTNET", "dotnet"),
            Self::Node => ("DIGUA_NODE", "node"),
        };

        std::env::var(variable).unwrap_or_else(|_| default_program.to_owned())
    }
}
