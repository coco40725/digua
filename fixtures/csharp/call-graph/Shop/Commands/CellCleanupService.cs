using Microsoft.Extensions.Hosting;

namespace Shop.Commands;

public sealed class CellCleanupService : BackgroundService
{
    protected override Task ExecuteAsync(CancellationToken stoppingToken) => Task.Delay(1000, stoppingToken);
}
