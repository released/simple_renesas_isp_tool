#include <stdio.h>
#include "ra6m3_boot_memory.h"

static uint32_t source[4096];
static uint32_t destination[4098];

int main(void)
{
    size_t length;
    size_t at;
    unsigned long checks;

    checks = 0UL;
    for (length = 0U; length <= 4096U; ++length)
    {
        for (at = 0U; at < 4096U; ++at)
        {
            source[at] = (uint32_t)at ^ 0xA55A1234UL;
        }
        for (at = 0U; at < 4098U; ++at)
        {
            destination[at] = 0xDEADBEEFUL;
        }
        Ra6m3BootCopyWords(destination + 1U, source, length);
        if (destination[0] != 0xDEADBEEFUL || destination[length + 1U] != 0xDEADBEEFUL)
        {
            return 1;
        }
        for (at = 0U; at < length; ++at)
        {
            if (destination[at + 1U] != source[at])
            {
                return 2;
            }
            ++checks;
        }
    }
    printf("PASS %lu exact bootstrap word copies with poisoned RAM and boundary guards\n", checks);
    return 0;
}
