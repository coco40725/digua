namespace Confluent.Kafka;

public interface IProducer<TKey, TValue>
{
    Task ProduceAsync(string topic, TValue value);
}
