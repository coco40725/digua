namespace Shop.Time;

public interface IClock
{
    DateTimeOffset Now { get; }
}
