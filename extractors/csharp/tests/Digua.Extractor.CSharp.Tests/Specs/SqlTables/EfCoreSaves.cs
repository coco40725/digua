namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "EF Core 改了物件再存檔，會記下改到哪張表和在哪裡存檔")]
public sealed class EfCoreSaves(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "折價券改名或累加編輯次數，記成改了 `Coupons`")]
    public void ChangingAnEntityProperty_IsAChangeOfItsTable()
    {
        Assert.Equal(["Coupons"], snapshot.ListChangedTables("Coupon.Rename"));
        Assert.Equal(["Coupons"], snapshot.ListChangedTables("Coupon.Touch"));
    }

    [Fact(DisplayName = "建立一張新折價券，記成改了 `Coupons`")]
    public void CreatingAnEntity_IsAChangeOfItsTable()
    {
        Assert.Equal(["Coupons"], snapshot.ListChangedTables("CouponDesk.Draft"));
    }

    [Fact(DisplayName = "改一個不存資料庫的物件，不記")]
    public void ChangingAnObjectWithoutADbSet_IsNotATableChange()
    {
        Assert.Empty(snapshot.ListChangedTables("CouponDesk.Count"));
    }

    [Fact(DisplayName = "呼叫 `SaveChanges` 的改名方法算存檔，只建草稿的不算")]
    public void OnlyMethodsCallingSaveChanges_AreSaves()
    {
        Assert.True(snapshot.HasEntitySave("CouponDesk.RenameAsync"));
        Assert.False(snapshot.HasEntitySave("CouponDesk.Draft"));
    }
}
