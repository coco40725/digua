using System.Text.Json;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>repo 裡每份 appsettings.json 的設定值，key 用 ASP.NET Core 的冒號寫法，不分大小寫；同一個 key 在不同檔案的值都留著。</summary>
public sealed class ConfigurationValues
{
    private const string FileName = "appsettings.json";

    private static readonly JsonDocumentOptions ReadOptions = new() { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true };
    private static readonly HashSet<string> SkippedFolders = new(StringComparer.OrdinalIgnoreCase) { "bin", "obj", "node_modules", ".git" };

    private readonly Dictionary<string, HashSet<string>> valuesByKey = new(StringComparer.OrdinalIgnoreCase);

    public static ConfigurationValues Load(string repositoryRoot)
    {
        var configuration = new ConfigurationValues();

        foreach (var path in ListFiles(repositoryRoot))
        {
            configuration.AddFile(path);
        }

        return configuration;
    }

    public IReadOnlyCollection<string>? FindValues(string key) => valuesByKey.GetValueOrDefault(key);

    private static IEnumerable<string> ListFiles(string repositoryRoot)
    {
        var options = new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, MatchCasing = MatchCasing.CaseInsensitive };

        return Directory.EnumerateFiles(repositoryRoot, FileName, options).Where(path => !IsSkipped(repositoryRoot, path));
    }

    private static bool IsSkipped(string repositoryRoot, string path)
    {
        return Path.GetRelativePath(repositoryRoot, path).Split(Path.DirectorySeparatorChar).Any(SkippedFolders.Contains);
    }

    private void AddFile(string path)
    {
        try
        {
            using var document = JsonDocument.Parse(File.ReadAllText(path), ReadOptions);

            AddElement(string.Empty, document.RootElement);
        }
        catch (JsonException exception)
        {
            Console.Error.WriteLine($"digua: skipped {path}: {exception.Message}");
        }
    }

    private void AddElement(string key, JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in element.EnumerateObject())
            {
                AddElement(key.Length == 0 ? property.Name : $"{key}:{property.Name}", property.Value);
            }

            return;
        }

        if (element.ValueKind == JsonValueKind.String)
        {
            AddValue(key, element.GetString() ?? string.Empty);
        }
    }

    private void AddValue(string key, string value)
    {
        if (!valuesByKey.TryGetValue(key, out var values))
        {
            values = new HashSet<string>(StringComparer.Ordinal);
            valuesByKey[key] = values;
        }

        values.Add(value);
    }
}
