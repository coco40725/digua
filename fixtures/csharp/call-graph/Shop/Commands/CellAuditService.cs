using Microsoft.Extensions.Hosting;

namespace Shop.Commands;

public sealed class CellAuditService : BackgroundService
{
    protected override Task ExecuteAsync(CancellationToken stoppingToken) => Task.Delay(2000, stoppingToken);
}
