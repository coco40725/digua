using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class GraphqlTestRequestTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void SelectionWithoutBraces_IsAQueryFromTheTestMethod()
    {
        var request = FindRequest("CatalogGraphqlTests.LoadOrder");

        Assert.Equal("query", request.GetProperty("operation").GetString());
        Assert.Equal(["order"], ReadList(request, "root_fields"));
        Assert.Equal(["order.id", "order.total"], ReadList(request, "nested_fields"));
    }

    [Fact]
    public void QueryInAFieldConstant_IsSentByTheMethodReadingIt_WithFragmentsExpanded()
    {
        var request = FindRequest("CatalogGraphqlTests.LoadFeatured");

        Assert.Equal(["featured"], ReadList(request, "root_fields"));
        Assert.Equal(["featured.discount", "featured.id"], ReadList(request, "nested_fields").Order(StringComparer.Ordinal));
    }

    [Fact]
    public void InterpolatedArgumentValue_StillReadsAsAMutation()
    {
        var request = FindRequest("CatalogGraphqlTests.RenameOrder");

        Assert.Equal("mutation", request.GetProperty("operation").GetString());
        Assert.Equal(["renameOrder"], ReadList(request, "root_fields"));
    }

    [Fact]
    public void PlainWordsJsonAndTheWrappingHelper_AreNotRequests()
    {
        string[] senders = ["CatalogGraphqlTests.SayHello", "CatalogGraphqlTests.SendJson", "CatalogGraphqlTests.Send("];

        Assert.All(senders, sender => Assert.Empty(ListRequests(sender)));
    }

    [Fact]
    public void ProductionCode_DoesNotSendGraphqlRequests()
    {
        Assert.All(snapshot.Root.GetProperty("outbound_requests").EnumerateArray(), request => Assert.StartsWith("cs:Shop.Tests:", request.GetProperty("from").GetString(), StringComparison.Ordinal));
    }

    private JsonElement FindRequest(string senderFragment) => Assert.Single(ListRequests(senderFragment));

    private List<JsonElement> ListRequests(string senderFragment)
    {
        return snapshot.Root.GetProperty("outbound_requests").EnumerateArray()
            .Where(request => request.GetProperty("from").GetString()!.Contains(senderFragment, StringComparison.Ordinal))
            .ToList();
    }

    private static List<string> ReadList(JsonElement request, string propertyName) => request.GetProperty(propertyName).EnumerateArray().Select(item => item.GetString()!).ToList();
}
