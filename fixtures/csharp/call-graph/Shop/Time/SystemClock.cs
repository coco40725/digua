namespace Shop.Time;

public sealed class SystemClock : IClock
{
    public DateTimeOffset Now => Normalize(DateTimeOffset.UtcNow);

    public static DateTimeOffset Normalize(DateTimeOffset value) => value.ToUniversalTime();
}
