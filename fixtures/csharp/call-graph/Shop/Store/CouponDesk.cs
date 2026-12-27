namespace Shop.Store;

public sealed class CouponDesk(ShopDbContext db)
{
    public async Task RenameAsync(Coupon coupon)
    {
        coupon.Rename("spring");
        await db.SaveChangesAsync();
    }

    public Coupon Draft() => new() { Id = 1 };

    public void Count(CouponSheet sheet) => sheet.Printed++;
}
