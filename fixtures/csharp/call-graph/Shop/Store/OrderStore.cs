using Shop.EntityFrameworkCore;
using Shop.Orders;

namespace Shop.Store;

public sealed class OrderStore(ShopDbContext db)
{
    public List<Order> ListOrders() => db.Orders.Where(order => order.Total > 0).ToList();

    public async Task AddCustomerAsync(Customer customer)
    {
        db.Customers.Add(customer);
        await db.SaveChangesAsync();
    }

    public Task PurgeAuditAsync() => db.AuditEntries.ExecuteDeleteAsync();

    public void CorrectOrder(Order order) => db.Orders.Update(order);

    public Task AnonymizeCustomersAsync() => db.Customers.ExecuteUpdateAsync(_ => "anonymous");

    public void RemoveOrder(Order order) => db.Set<Order>().Remove(order);

    public void IssueCoupon(Coupon coupon) => db.Add(coupon);

    public void KeepInMemory(Order order) => new List<Order>().Add(order);
}
