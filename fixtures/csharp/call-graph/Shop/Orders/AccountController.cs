using Shop.Web;

namespace Shop.Orders;

public sealed class AccountController : ControllerBase
{
    [HttpPost]
    public Task RegisterAsync() => Task.CompletedTask;
}
