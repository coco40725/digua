use std::io::ErrorKind;
use std::path::Path;

use digua_core::view::architecture::{
    ARCHITECTURE_CONFIG_PATH, ArchitectureConfig, ArchitectureConfigFile,
};

pub fn load_architecture_config(tree_root: &Path) -> ArchitectureConfigFile {
    let config_path = tree_root.join(ARCHITECTURE_CONFIG_PATH);

    match std::fs::read_to_string(&config_path) {
        Ok(config_text) => parse_architecture_config(&config_text),
        Err(error) if error.kind() == ErrorKind::NotFound => ArchitectureConfigFile::Missing,
        Err(error) => ArchitectureConfigFile::Invalid(format!(
            "{ARCHITECTURE_CONFIG_PATH} could not be read: {error}"
        )),
    }
}

pub fn parse_architecture_config(config_text: &str) -> ArchitectureConfigFile {
    match serde_yaml_ng::from_str::<Option<ArchitectureConfig>>(config_text) {
        Ok(config) => ArchitectureConfigFile::Parsed(config.unwrap_or_default()),
        Err(error) => {
            ArchitectureConfigFile::Invalid(format!("{ARCHITECTURE_CONFIG_PATH}: {error}"))
        }
    }
}

#[cfg(test)]
mod tests {
    use digua_core::view::architecture::{
        ArchitectureConfig, ArchitectureConfigFile, DeclaredLayers,
    };

    use super::parse_architecture_config;

    fn describe_problem(config_text: &str) -> String {
        match parse_architecture_config(config_text) {
            ArchitectureConfigFile::Invalid(message) => message,
            other => format!("parsed: {other:?}"),
        }
    }

    #[test]
    fn layers_are_read_top_to_bottom() {
        let config_text =
            "layers:\n  backend: [Ims.Api, Ims.Service, Ims.Core]\n  frontend: [pages, api]\n";

        assert_eq!(
            parse_architecture_config(config_text).layers(),
            DeclaredLayers {
                backend: vec![
                    "Ims.Api".to_owned(),
                    "Ims.Service".to_owned(),
                    "Ims.Core".to_owned()
                ],
                frontend: vec!["pages".to_owned(), "api".to_owned()],
            }
        );
    }

    #[test]
    fn misspelled_key_is_rejected_with_its_name() {
        let problem = describe_problem("layers:\n  backnd: [Ims.Api]\n");

        assert!(problem.contains(".digua/architecture.yml"), "{problem}");
        assert!(problem.contains("backnd"), "{problem}");
    }

    #[test]
    fn unknown_top_level_section_is_rejected() {
        let problem = describe_problem("packages:\n  chart: echarts\n");

        assert!(problem.contains("packages"), "{problem}");
    }

    #[test]
    fn layer_list_must_be_a_sequence() {
        let problem = describe_problem("layers:\n  backend: Ims.Api\n");

        assert!(problem.contains("sequence"), "{problem}");
    }

    #[test]
    fn empty_or_comment_only_file_declares_nothing() {
        for config_text in ["", "# layers come later\n"] {
            assert_eq!(
                parse_architecture_config(config_text),
                ArchitectureConfigFile::Parsed(ArchitectureConfig::default())
            );
        }
    }
}
