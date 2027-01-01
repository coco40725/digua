using System.Diagnostics;
using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

/// <summary>所有測試共用的快照：對 fixtures/csharp/call-graph 只跑一次 extractor。</summary>
[CollectionDefinition(Name)]
public sealed class ExtractedSnapshotCollection : ICollectionFixture<ExtractedSnapshot>
{
    public const string Name = "extracted snapshot";
}

/// <summary>對 fixtures/csharp/call-graph 實際執行一次 extractor 得到的快照。</summary>
public sealed class ExtractedSnapshot
{
    public ExtractedSnapshot()
    {
        var fixtureRoot = FindFixtureRoot("call-graph");
        var request = JsonSerializer.Serialize(new { protocol_version = 1, repository_root = fixtureRoot, revision = "fixture" });
        var snapshotText = RunExtractor(request);

        Root = JsonDocument.Parse(snapshotText).RootElement.Clone();
        EnsureEveryProjectAnalyzed(Root);
    }

    public JsonElement Root { get; }

    public IEnumerable<JsonElement> Edges => Root.GetProperty("edges").EnumerateArray();

    public IEnumerable<JsonElement> Symbols => Root.GetProperty("symbols").EnumerateArray();

    public IEnumerable<JsonElement> Dispatches => Root.TryGetProperty("dispatches", out var dispatches) ? dispatches.EnumerateArray() : [];

    public JsonElement? FindDispatch(string fromSuffix, string viaSuffix, string toSuffix)
    {
        var matches = Dispatches.Where(dispatch =>
            dispatch.GetProperty("from").GetString()!.EndsWith(fromSuffix, StringComparison.Ordinal)
            && dispatch.GetProperty("via").GetString()!.EndsWith(viaSuffix, StringComparison.Ordinal)
            && dispatch.GetProperty("to").GetString()!.EndsWith(toSuffix, StringComparison.Ordinal));

        return matches.Select(dispatch => (JsonElement?)dispatch).FirstOrDefault();
    }

    public bool HasEdge(string kind, string resolution, string fromSuffix, string toSuffix)
    {
        return Edges.Any(edge =>
            edge.GetProperty("kind").GetString() == kind
            && edge.GetProperty("resolution").GetString() == resolution
            && edge.GetProperty("from").GetString()!.EndsWith(fromSuffix, StringComparison.Ordinal)
            && edge.GetProperty("to").GetString()!.EndsWith(toSuffix, StringComparison.Ordinal));
    }

    public JsonElement FindDbAccess(string fromFragment)
    {
        return Root.GetProperty("db_access").EnumerateArray().First(access => access.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal));
    }

    public IReadOnlyList<string> ListSql(string fromFragment)
    {
        return Root.GetProperty("db_access").EnumerateArray()
            .Where(access => access.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal))
            .Select(access => access.GetProperty("sql").GetString()!)
            .Distinct()
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    public IReadOnlyDictionary<string, IReadOnlyList<string>> MapSqlHolders(string fromFragment)
    {
        return Root.GetProperty("db_access").EnumerateArray()
            .Where(access => access.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal))
            .ToDictionary(
                access => access.GetProperty("sql").GetString()!,
                access => (IReadOnlyList<string>)(access.TryGetProperty("held_by", out var holders) ? holders.EnumerateArray().Select(holder => holder.GetString()!).ToList() : []));
    }

    public IReadOnlyList<string> ListChangedTables(string fromFragment)
    {
        return Root.GetProperty("entity_changes").EnumerateArray()
            .Where(change => change.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal))
            .Select(change => change.GetProperty("table").GetString()!)
            .ToList();
    }

    public bool HasEntitySave(string fromFragment)
    {
        return Root.GetProperty("entity_saves").EnumerateArray().Any(owner => owner.GetString()!.Contains(fromFragment, StringComparison.Ordinal));
    }

    public bool HasDynamicSql(string fromFragment)
    {
        return Root.GetProperty("unresolved").EnumerateArray()
            .Any(entry => entry.GetProperty("reason").GetString() == "dynamic-sql" && entry.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal));
    }

    public IReadOnlyList<string> ListDbSets(string fromFragment)
    {
        return Root.GetProperty("db_access").EnumerateArray()
            .Where(access => access.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal))
            .Select(access => access.TryGetProperty("via", out var via) ? via.GetString()! : "(none)")
            .Distinct()
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    public IReadOnlyList<string> ListDatabases(string fromFragment)
    {
        return Root.GetProperty("db_access").EnumerateArray()
            .Where(access => access.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal))
            .Select(access => access.TryGetProperty("database", out var database) ? database.GetString()! : "(none)")
            .Distinct()
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    public IReadOnlyList<JsonElement> ListExternalCalls(string fromFragment)
    {
        return Root.GetProperty("external_calls").EnumerateArray()
            .Where(call => call.GetProperty("from").GetString()!.Contains(fromFragment, StringComparison.Ordinal))
            .ToList();
    }

    public JsonElement? FindSchemaTable(string name)
    {
        var matches = Root.GetProperty("schema_tables").EnumerateArray().Where(table => table.GetProperty("name").GetString() == name).ToList();

        return matches.Count == 0 ? null : matches[0];
    }

    public JsonElement GetSymbolDoc(string idSuffix)
    {
        return Symbols.Single(symbol => symbol.GetProperty("id").GetString()!.EndsWith(idSuffix, StringComparison.Ordinal)).GetProperty("doc");
    }

    public JsonElement? FindSymbol(string name)
    {
        var matches = Symbols.Where(symbol => symbol.GetProperty("name").GetString() == name).ToList();

        return matches.Count == 0 ? null : matches[0];
    }

    public static string RunExtractor(string request, IReadOnlyDictionary<string, string>? environment = null)
    {
        var extractorPath = Path.Combine(AppContext.BaseDirectory, "digua-extractor-csharp.dll");
        var startInfo = new ProcessStartInfo("dotnet", [extractorPath])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };

        foreach (var (name, value) in environment ?? new Dictionary<string, string>())
        {
            startInfo.Environment[name] = value;
        }

        using var process = Process.Start(startInfo)!;
        var standardError = process.StandardError.ReadToEndAsync();

        process.StandardInput.Write(request);
        process.StandardInput.Close();

        var snapshotText = process.StandardOutput.ReadToEnd();

        process.WaitForExit();

        return process.ExitCode == 0 ? snapshotText : throw new InvalidOperationException(standardError.Result);
    }

    public static JsonElement ExtractFiles(IReadOnlyDictionary<string, string> files)
    {
        var repositoryRoot = Directory.CreateTempSubdirectory("digua-files-").FullName;

        try
        {
            foreach (var (name, text) in files)
            {
                File.WriteAllText(Path.Combine(repositoryRoot, name), text);
            }

            var request = JsonSerializer.Serialize(new { protocol_version = 1, repository_root = repositoryRoot, revision = "files" });

            return JsonDocument.Parse(RunExtractor(request)).RootElement.Clone();
        }
        finally
        {
            Directory.Delete(repositoryRoot, recursive: true);
        }
    }

    private static void EnsureEveryProjectAnalyzed(JsonElement root)
    {
        var skippedProjects = root.GetProperty("projects").EnumerateArray()
            .Where(project => project.GetProperty("status").GetString() != "analyzed")
            .Select(project => $"{project.GetProperty("path").GetString()}: {(project.TryGetProperty("reason", out var reason) ? reason.GetString() : "no reason")}")
            .ToList();

        if (skippedProjects.Count > 0)
        {
            throw new InvalidOperationException("fixture projects were skipped:\n" + string.Join("\n", skippedProjects));
        }
    }

    public static string FindFixtureRoot(string fixtureName)
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "fixtures", "csharp", fixtureName);

            if (Directory.Exists(candidate))
            {
                return candidate;
            }
        }

        throw new DirectoryNotFoundException($"fixtures/csharp/{fixtureName} not found above the test output directory");
    }
}
