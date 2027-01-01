namespace Digua.Extractor.CSharp.Tests.Specs.RequestLinks;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "前端請求對到後端 API")]
[Trait("Rule", "會記下 GraphQL 欄位回傳什麼型別，讓巢狀欄位對得到後端；看不出型別就不記")]
public sealed class FieldTypes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "查出貨單回傳一整串，記成出貨單")]
    public void RootResolver_ReturnsTheElementTypeWithoutTaskAndList()
    {
        Assert.Equal("Shipment", FindReturnedType("Query", "shipments"));
    }

    [Fact(DisplayName = "出貨單的貨運商、包裹，和包裹的重量，都記下型別")]
    public void PlainPropertyOfAReturnedType_IsAFieldWithThePropertyType()
    {
        Assert.Equal("Carrier", FindReturnedType("Shipment", "carrier"));
        Assert.Equal("Parcel", FindReturnedType("Shipment", "parcels"));
        Assert.Equal("Int32", FindReturnedType("Parcel", "weight"));
    }

    [Fact(DisplayName = "替貨運商另外寫的標籤欄位，算在貨運商上")]
    public void ResolverMethodOnAnObjectTypeClass_BelongsToTheRuntimeType()
    {
        Assert.Equal("String", FindReturnedType("Carrier", "label"));
    }

    [Fact(DisplayName = "設定裡宣告「不可空白的包裹」，記成包裹")]
    public void DescriptorFieldWithDeclaredType_UnwrapsNonNullAndObjectType()
    {
        Assert.Equal("Parcel", FindReturnedType("Shipment", "heaviest"));
    }

    [Fact(DisplayName = "訂單總額由另一個方法計算，型別看那個方法回傳什麼")]
    public void DescriptorResolveWith_UsesTheResolverReturnType()
    {
        Assert.Equal("Decimal", FindReturnedType("Order", "total"));
    }

    [Fact(DisplayName = "訂單標籤只看得出是 `object`，不記")]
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
