namespace Dapper;

public readonly struct CommandDefinition(string commandText, object? parameters = null)
{
    public string CommandText { get; } = commandText;

    public object? Parameters { get; } = parameters;
}
