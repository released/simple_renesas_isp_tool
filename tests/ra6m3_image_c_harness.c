#include "ra6m3_image_contract.h"

int TestRa6m3Vectors(const unsigned char *bytes, unsigned long size)
{
    return (int)Ra6m3VectorsValidate(bytes, size);
}
