using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.TestList;

internal static class ListedTests
{
    public static IEnumerable<JsonElement> List(ExtractedSnapshot snapshot) => snapshot.Root.GetProperty("test_cases").EnumerateArray();

    public static JsonElement Find(ExtractedSnapshot snapshot, string name) => List(snapshot).Single(entry => entry.GetProperty("name").GetString() == name);
}
