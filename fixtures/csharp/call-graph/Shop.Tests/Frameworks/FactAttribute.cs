namespace Xunit;

[AttributeUsage(AttributeTargets.Method)]
public class FactAttribute : Attribute
{
    public string? DisplayName { get; set; }

    public string? Skip { get; set; }
}
