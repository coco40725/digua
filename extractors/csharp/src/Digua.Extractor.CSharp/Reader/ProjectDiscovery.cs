namespace Digua.Extractor.CSharp.Reader;

/// <summary>找出 repo 裡要分析的 C# 專案，測試專案不算。</summary>
public static class ProjectDiscovery
{
    private static readonly string[] ExcludedDirectories = ["bin", "obj", ".git", "node_modules"];

    public static IReadOnlyList<string> FindProjects(string repositoryRoot)
    {
        return Directory
            .EnumerateFiles(repositoryRoot, "*.csproj", SearchOption.AllDirectories)
            .Where(projectPath => !IsInExcludedDirectory(repositoryRoot, projectPath))
            .Where(projectPath => !IsTestProject(projectPath))
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    private static bool IsInExcludedDirectory(string repositoryRoot, string projectPath)
    {
        var relativePath = Path.GetRelativePath(repositoryRoot, projectPath);
        var directories = relativePath.Split(Path.DirectorySeparatorChar);

        return directories.Any(directory => ExcludedDirectories.Contains(directory, StringComparer.OrdinalIgnoreCase));
    }

    private static bool IsTestProject(string projectPath)
    {
        var projectText = File.ReadAllText(projectPath);

        return projectText.Contains("Microsoft.NET.Test.Sdk", StringComparison.OrdinalIgnoreCase)
            || projectText.Contains("<IsTestProject>true</IsTestProject>", StringComparison.OrdinalIgnoreCase);
    }
}
