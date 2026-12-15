using Microsoft.Extensions.DependencyInjection;

namespace Shop.Commands;

public static class CommandRegistrations
{
    public static IServiceCollection AddCellCommands(this IServiceCollection services)
    {
        services.AddScoped<ICommandHandler<SaveCellsCommand, string>, SaveCellsHandler>();
        services.AddScoped(typeof(ICellNotifier), typeof(PushCellNotifier));
        services.AddHostedService<CellCleanupService>();

        return services;
    }
}
