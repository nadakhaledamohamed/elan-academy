using System.Security.Cryptography;

namespace PremiumAcademy.API.Services;

/// <summary>Short references a person can read out, e.g. EL-7KQ2M9XA. No 0/O or 1/I/L to confuse.</summary>
public sealed class ReferenceGenerator
{
    private const string Alphabet = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

    public string Next(string prefix = "EL") => prefix + "-" + new string(RandomNumberGenerator.GetItems<char>(Alphabet, 8));
}
