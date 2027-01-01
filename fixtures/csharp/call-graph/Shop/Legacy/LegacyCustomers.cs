using Dapper;
using Microsoft.Data.SqlClient;

namespace Shop.Legacy;

public sealed class LegacyCustomers
{
    public SqlCommand FindCustomer() => new("SELECT name FROM dbo.legacy_customers WHERE id = @Id");

    public CommandDefinition FindOrders(string connectionString)
    {
        using var connection = new SqlConnection(connectionString);

        return new CommandDefinition("SELECT id FROM dbo.legacy_orders");
    }

    public SqlCommand CountVisits()
    {
        var command = new SqlCommand();

        command.CommandText = "SELECT count(*) FROM dbo.legacy_visits";

        return command;
    }

    public void RunPlugin(dynamic plugin) => plugin.Execute();
}
