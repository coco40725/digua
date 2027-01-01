using Shop.Web;

namespace Shop.Orders;

[Route("api/[controller]/[action]")]
public sealed class RefundController : ControllerBase
{
    [HttpPost]
    public Task ApproveAsync() => Task.CompletedTask;

    public Task Status() => Task.CompletedTask;

    [NonAction]
    public Task RecalculateAsync() => Task.CompletedTask;
}
