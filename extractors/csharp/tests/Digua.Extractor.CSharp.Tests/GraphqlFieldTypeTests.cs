namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class GraphqlFieldTypeTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void RootResolver_ReturnsTheElementTypeWithoutTaskAndList()
    {
        Assert.Equal("Shipment", FindReturnedType("Query", "shipments"));
    }

    [Fact]
    public void PlainPropertyOfAReturnedType_IsAFieldWithThePropertyType()
    {
        Assert.Equal("Carrier", FindReturnedType("Shipment", "carrier"));
        Assert.Equal("Parcel", FindReturnedType("Shipment", "parcels"));
        Assert.Equal("Int32", FindReturnedType("Parcel", "weight"));
    }

    [Fact]
    public void ResolverMethodOnAnObjectTypeClass_BelongsToTheRuntimeType()
    {
        Assert.Equal("String", FindReturnedType("Carrier", "label"));
    }

    [Fact]
    public void DescriptorFieldWithDeclaredType_UnwrapsNonNullAndObjectType()
    {
        Assert.Equal("Parcel", FindReturnedType("Shipment", "heaviest"));
    }

    [Fact]
    public void DescriptorResolveWith_UsesTheResolverReturnType()
    {
        Assert.Equal("Decimal", FindReturnedType("Order", "total"));
    }

    [Fact]
    public void ResolveLambdaReturningObject_IsLeftOutRatherThanGuessed()
    {
        Assert.Null(FindReturnedType("Order", "label"));
    }

    private string? FindReturnedType(string owner, string name)
    {
        return snapshot.Root.GetProperty("graphql_fields").EnumerateArray()
            .Where(field => field.GetProperty("owner").GetString() == owner && field.GetProperty("name").GetString() == name)
            .Select(field => field.GetProperty("returns").GetString())
            .FirstOrDefault();
    }
}
