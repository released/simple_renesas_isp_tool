#include "firmware_update_profile.h"
#include "image_vectors.h"
#include "ra6m3_page_writer.h"
#include "isp_device_client.h"
#include <algorithm>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>

extern "C" int TestRa6m3Vectors(const unsigned char*, unsigned long);
std::size_t TestRa6m3Template();

namespace {
namespace fw = firmware_upgrade::firmware_update;
namespace isp = firmware_upgrade::isp;
std::size_t checks = 0;

void Check(bool passed, const char* name) {
    ++checks;
    if (!passed) throw std::runtime_error(name);
}

void Put(std::vector<std::uint8_t>& bytes, std::size_t at, std::uint32_t value) {
    for (std::size_t i = 0; i != 4; ++i) bytes.at(at + i) = std::uint8_t(value >> (8 * i));
}

void Seal(std::vector<std::uint8_t>& bytes) {
    Put(bytes, bytes.size() - 4, fw::Crc32(bytes.data(), bytes.size() - 4));
}

fw::Profile Profile(unsigned protocol) {
    return protocol == 0x49 ? fw::Profile::I2cUpgrade :
        protocol == 0x58 ? fw::Profile::XmodemUpgrade : fw::Profile::UartUpgrade;
}

// Synthetic code consists of a Thumb self-loop. It is never a board image.
std::vector<std::uint8_t> Fixture(unsigned protocol, std::size_t size = 0x700) {
    std::vector<std::uint8_t> bytes(size, 0xFF);
    const std::uint32_t handler = RA6M3_IMAGE_APP_START + RA6M3_IMAGE_CODE_OFFSET + 1;
    for (std::size_t i = RA6M3_IMAGE_CODE_OFFSET; i + 1 < size - 4; i += 2) {
        bytes[i] = 0xFE;
        bytes[i + 1] = 0xE7;
    }
    const std::uint32_t descriptor[] = {
        RA6M3_IMAGE_IRQ_ABI, RA6M3_IMAGE_VECTOR_OFFSET, RA6M3_IMAGE_VECTOR_COUNT,
        RA6M3_IMAGE_CODE_OFFSET, RA6M3_IMAGE_RAM_START, RA6M3_IMAGE_STACK_END, 0, 0};
    for (std::size_t i = 0; i < 8; ++i) Put(bytes, 0x200 + i * 4, descriptor[i]);
    for (std::size_t i = 0; i < RA6M3_IMAGE_VECTOR_COUNT; ++i) {
        const bool reserved = i == 8 || i == 9 || i == 10 || i == 13;
        Put(bytes, 0x400 + i * 4, i == 0 ? RA6M3_IMAGE_STACK_END : reserved ? 0 : handler);
    }
    std::copy_n(bytes.begin() + 0x400, 8, bytes.begin());
    std::fill(bytes.begin() + 0x100, bytes.begin() + 0x180, std::uint8_t(0));
    Put(bytes, 0x100, 0x00505349);
    Put(bytes, 0x104, 0x00038006);
    Put(bytes, 0x108, protocol | 0x01010000);
    Put(bytes, 0x10C, RA6M3_IMAGE_TARGET_ID);
    Put(bytes, 0x110, 0x00010000);
    Put(bytes, 0x114, 20261203);
    Put(bytes, 0x118, static_cast<std::uint32_t>(size));
    Put(bytes, 0x11C, RA6M3_IMAGE_APP_START);
    Put(bytes, 0x120, RA6M3_IMAGE_APP_CAPACITY);
    Put(bytes, 0x124, RA6M3_IMAGE_FLASH_SIZE);
    Put(bytes, 0x128, RA6M3_IMAGE_BOOT_SIZE);
    Put(bytes, 0x12C, RA6M3_IMAGE_ERASE_SIZE);
    if (protocol == 0x49) {
        Put(bytes, 0x130, 100000);
        Put(bytes, 0x134, 0x20);
    }
    std::memcpy(bytes.data() + 0x140, "R7FA6M3AH3CFC", 13);
    std::memcpy(bytes.data() + 0x150, "RA6M3", 5);
    Put(bytes, 0x15C, RA6M3_IMAGE_MINIMUM_SIZE);
    Put(bytes, 0x160, IP_MAGIC);
    Put(bytes, 0x164, protocol == 0x49 ? 0x02012003 : 0x04012003);
    Put(bytes, 0x168, RA6M3_IMAGE_IRQ_ABI);
    Put(bytes, 0x16C, 0x10000);
    Put(bytes, 0x170, protocol == 0x49 ? 0 : 115200);
    Seal(bytes);
    return bytes;
}

void ExpectBad(std::vector<std::uint8_t> bytes, int result, const char* name) {
    Seal(bytes);
    Check(TestRa6m3Vectors(bytes.data(), static_cast<unsigned long>(bytes.size())) == result, name);
    fw::ImageInfo info;
    std::wstring error;
    Check(!fw::ValidateImage(fw::Profile::UartUpgrade, bytes, &info, &error), name);
    Check(!error.empty(), "Negative image has an explanation");
}

void Vectors() {
    for (const unsigned protocol : {0x49U, 0x55U, 0x58U}) {
        for (const auto size : {std::size_t(RA6M3_IMAGE_MINIMUM_SIZE), std::size_t(0x10000),
                               std::size_t(RA6M3_IMAGE_APP_CAPACITY)}) {
            const auto bytes = Fixture(protocol, size);
            fw::ImageInfo info;
            std::wstring error;
            Check(TestRa6m3Vectors(bytes.data(), static_cast<unsigned long>(bytes.size())) == 0,
                  "C ABI accepts valid synthetic image");
            Check(fw::ValidateImage(Profile(protocol), bytes, &info, &error),
                  "Production PC parser accepts A3V1 image");
            Check(info.policy.irq_abi == RA6M3_IMAGE_IRQ_ABI &&
                  info.target_id == RA6M3_IMAGE_TARGET_ID && error.empty(), "Identity decoded");
        }
    }
    const auto good = Fixture(0x55);
    Check(TestRa6m3Vectors(nullptr, 0) == RA6M3_VECTORS_BAD_SIZE, "Null input");
    for (unsigned long size = 0; size < RA6M3_IMAGE_MINIMUM_SIZE; ++size) {
        Check(TestRa6m3Vectors(good.data(), size) == RA6M3_VECTORS_BAD_SIZE, "Every short extent");
    }
    Check(TestRa6m3Vectors(good.data(), 0xFFFFFFFFUL) == RA6M3_VECTORS_BAD_SIZE,
          "Oversized extent is rejected before reading");
    Check(TestRa6m3Vectors(good.data(), 0x701) == RA6M3_VECTORS_BAD_SIZE, "Unaligned extent");
    for (std::size_t at = 0x200; at < 0x220; ++at) {
        auto bytes = good;
        bytes[at] ^= 1;
        ExpectBad(bytes, RA6M3_VECTORS_BAD_DESCRIPTOR, "Every descriptor byte bound");
    }
    for (const auto at : {0x8U, 0xFCU, 0x220U, 0x3FCU, 0x5C0U, 0x5FCU}) {
        auto bytes = good;
        bytes[at] = 0;
        ExpectBad(bytes, RA6M3_VECTORS_BAD_PADDING, "Prefix and vector padding preserved");
    }
    for (const std::uint32_t sp : std::vector<std::uint32_t>{0U, 0xFFFFFFFFU, RA6M3_IMAGE_RAM_START,
            RA6M3_IMAGE_STACK_END + 8, RA6M3_IMAGE_STACK_END - 1}) {
        auto bytes = good;
        Put(bytes, 0x400, sp);
        ExpectBad(bytes, RA6M3_VECTORS_BAD_STACK, "Stack alignment and handoff exclusion");
    }
    auto bytes = good;
    Put(bytes, 0, RA6M3_IMAGE_STACK_END - 8);
    ExpectBad(bytes, RA6M3_VECTORS_BAD_PREFIX, "Prefix SP matches full table");
    bytes = good;
    Put(bytes, 4, RA6M3_IMAGE_APP_START + 0x605);
    ExpectBad(bytes, RA6M3_VECTORS_BAD_PREFIX, "Prefix entry matches full table");
    for (const std::uint32_t entry : std::vector<std::uint32_t>{0U, 0xFFFFFFFFU, RA6M3_IMAGE_APP_START + 0x600,
            RA6M3_IMAGE_APP_START + 0x101, RA6M3_IMAGE_APP_START + 0x6FD}) {
        bytes = good;
        Put(bytes, 0x404, entry);
        ExpectBad(bytes, RA6M3_VECTORS_BAD_ENTRY, "Entry is Thumb code outside metadata and CRC");
    }
    for (std::size_t i = 2; i < RA6M3_IMAGE_VECTOR_COUNT; ++i) {
        bytes = good;
        const bool reserved = i == 8 || i == 9 || i == 10 || i == 13;
        Put(bytes, 0x400 + 4 * i, reserved ? RA6M3_IMAGE_APP_START + 0x601 : 0x20000001);
        ExpectBad(bytes, i < 16 ? RA6M3_VECTORS_BAD_CORE : RA6M3_VECTORS_BAD_IRQ,
                  "Every vector slot is checked");
    }
    for (std::size_t i = 2; i < 16; ++i) {
        if (i == 7 || i == 8 || i == 9 || i == 10 || i == 13) continue;
        bytes = good;
        Put(bytes, 0x400 + 4 * i, 0);
        ExpectBad(bytes, RA6M3_VECTORS_BAD_CORE, "Required core exceptions cannot be absent");
    }
    bytes = good;
    for (std::size_t i = 16; i < 112; ++i) Put(bytes, 0x400 + 4 * i, 0);
    Put(bytes, 0x41C, 0);
    Check(TestRa6m3Vectors(bytes.data(), static_cast<unsigned long>(bytes.size())) == 0,
          "Unused ICU slots and M4 slot 7 may be zero");
    bytes = good;
    bytes[0x600] = 0xFF;
    bytes[0x601] = 0xFF;
    ExpectBad(bytes, RA6M3_VECTORS_BAD_ENTRY, "Erased instruction at entry");
}

void Metadata() {
    const auto good = Fixture(0x55);
    for (const auto at : {0x10CU, 0x11CU, 0x120U, 0x124U, 0x128U, 0x12CU,
                           0x140U, 0x150U, 0x15CU, 0x168U, 0x180U}) {
        auto bytes = good;
        bytes[at] ^= 1;
        Seal(bytes);
        fw::ImageInfo info;
        std::wstring error;
        Check(!fw::ValidateImage(fw::Profile::UartUpgrade, bytes, &info, &error),
              "A3V1 cannot authorize a different target or layout");
    }
    for (const auto profile : {fw::Profile::I2cUpgrade, fw::Profile::XmodemUpgrade}) {
        fw::ImageInfo info;
        std::wstring error;
        Check(!fw::ValidateImage(profile, good, &info, &error), "Cross-transport image rejection");
    }
    auto bytes = good;
    bytes.back() ^= 1;
    fw::ImageInfo info;
    std::wstring error;
    Check(!fw::ValidateImage(fw::Profile::UartUpgrade, bytes, &info, &error), "CRC gate retained");
    bytes = good;
    Put(bytes, 0x100, fw::kManifestMagic);
    Put(bytes, 0x108, 0x01050001);
    Put(bytes, 0x10C, 0x00010000 | RA6M3_IMAGE_TARGET_ID);
    Put(bytes, 0x130, 1);
    Put(bytes, 0x138, 0x710);
    Put(bytes, 0x13C, 0x708);
    Put(bytes, 0x164, 0x01012003);
    Put(bytes, 0x170, 0);
    Seal(bytes);
    Check(!fw::ValidateImage(fw::Profile::CanUpgrade, bytes, &info, &error),
          "New A3V1 support does not add RA6M3 CAN support");
}

std::vector<std::uint8_t> InfoBytes(const fw::ImageInfo& info) {
    std::vector<std::uint8_t> bytes(88, 0);
    bytes[0] = info.profile == fw::Profile::I2cUpgrade ? 2 :
        info.profile == fw::Profile::XmodemUpgrade ? 3 : 1;
    bytes[1] = ISP_MODE_APP;
    bytes[2] = info.policy.transports;
    bytes[3] = 64;
    bytes[4] = std::uint8_t(info.target_id);
    bytes[5] = std::uint8_t(info.target_id >> 8);
    bytes[6] = 1;
    Put(bytes, 8, info.application_start);
    Put(bytes, 12, info.application_capacity);
    Put(bytes, 16, info.code_flash_size);
    Put(bytes, 20, info.boot_reserved_size);
    Put(bytes, 24, info.erase_block_size);
    Put(bytes, 28, info.policy.minimum_boot_version);
    Put(bytes, 32, info.build);
    Put(bytes, 36, bytes[0] == 2 ? info.nominal_bitrate_mask : info.policy.device_uart_baud);
    Put(bytes, 40, info.version);
    Put(bytes, 44, info.build);
    Put(bytes, 48, info.image_size);
    bytes[52] = std::uint8_t(info.policy.version_control);
    bytes[53] = 1;
    bytes[54] = 0x3C;
    for (std::size_t i = 0; i < info.mcu_part.size(); ++i) bytes.at(56 + i) = std::uint8_t(info.mcu_part[i]);
    for (std::size_t i = 0; i < info.mcu_family.size(); ++i) bytes.at(72 + i) = std::uint8_t(info.mcu_family[i]);
    Put(bytes, 84, info.policy.irq_abi);
    return bytes;
}

void Installed(const std::vector<std::uint8_t>& bytes, fw::Profile profile) {
    fw::ImageInfo image;
    std::wstring error;
    Check(fw::ValidateImage(profile, bytes, &image, &error), "Installed input passes complete image gates");
    const auto info = InfoBytes(image);
    const std::vector<std::uint8_t> metadata(bytes.begin() + 0x100, bytes.begin() + 0x200);
    isp::TargetInfo target;
    Check(isp::ParseInfo(info, &target, &error), "Known ABI live INFO accepted");
    target.address = std::uint8_t(image.data_bitrate_mask);
    Check(isp::ValidateInstalledMetadata(metadata, target, &error), "Installed metadata accepts correct ABI minimum");
    auto altered = metadata;
    Put(altered, 92, fw::MinimumImageSizeForIrqAbi(image.policy.irq_abi) + 4);
    Check(!isp::ValidateInstalledMetadata(altered, target, &error), "Installed ABI minimum cannot drift");
    auto shortInfo = info;
    Put(shortInfo, 48, fw::MinimumImageSizeForIrqAbi(image.policy.irq_abi) - 4);
    Check(!isp::ParseInfo(shortInfo, &target, &error), "Live valid App cannot be shorter than its ABI");

    isp::Client client;
    std::vector<unsigned> commands;
    client.SetExchange([&](const std::vector<std::uint8_t>& tx, std::uint32_t,
                           std::vector<std::uint8_t>* rx, std::wstring*) {
        IspPacket request{}, reply{};
        Check(IspDecode(tx.data(), static_cast<unsigned short>(tx.size()), &request) != 0,
              "Real C decoder checks production client framing");
        commands.push_back(request.command);
        reply = request;
        reply.response = 1;
        if (request.command == ISP_CMD_INFO) {
            reply.length = 88;
            std::copy(info.begin(), info.end(), reply.data);
        } else {
            Check(request.command == ISP_CMD_READ_METADATA && request.length == 3 &&
                  request.data[1] == 0 && request.data[2] == 64,
                  "Read-only page requests only; no Flash command");
            Check(request.data[0] == (commands.size() - 2) * 64, "Ordered64-byte readback pages");
            reply.length = 64;
            std::copy_n(metadata.begin() + request.data[0], 64, reply.data);
        }
        unsigned char frame[ISP_FRAME_MAX]{};
        const auto count = IspEncode(&reply, frame);
        rx->assign(frame, frame + count);
        return true;
    });
    Check(client.Discover(&target, &error), "Production client discovers synthetic live App");
    target.address = std::uint8_t(image.data_bitrate_mask);
    std::vector<std::uint8_t> readback;
    Check(client.ReadMetadata(&readback, &error) && readback == metadata,
          "Production client reads all256 metadata bytes");
    Check(isp::ValidateInstalledMetadata(readback, target, &error), "Actual client readback validates");
    Check(commands == std::vector<unsigned>({ISP_CMD_INFO, ISP_CMD_READ_METADATA, ISP_CMD_READ_METADATA,
          ISP_CMD_READ_METADATA, ISP_CMD_READ_METADATA}), "Exactly five read-only transactions");
}

struct FlashModel {
    std::vector<std::uint8_t> bytes = std::vector<std::uint8_t>(RA6M3_IMAGE_APP_CAPACITY, 0xFF);
    std::size_t calls = 0;
    bool fail = false;
};

unsigned char Program(void* context, unsigned long address, const unsigned char* data) {
    auto& flash = *static_cast<FlashModel*>(context);
    ++flash.calls;
    Check(address >= RA6M3_IMAGE_APP_START && address <= RA6M3_IMAGE_RESERVED_START - 128 &&
          address % 128 == 0, "Physical page stays within App blocks");
    Check(reinterpret_cast<std::uintptr_t>(data) % 4 == 0, "Source page is word aligned");
    if (flash.fail) return 0;
    std::copy_n(data, 128, flash.bytes.begin() + address - RA6M3_IMAGE_APP_START);
    return 1;
}

void Pages() {
    FlashModel flash;
    Ra6m3PageWriter writer{};
    const unsigned char word[] = {0x12, 0x34, 0x56, 0x78};
    Check(!Ra6m3PageWriterFlush(nullptr), "Null page writer");
    Ra6m3PageWriterBegin(&writer, nullptr, nullptr);
    Check(!Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_APP_START, word), "Missing physical API");
    Ra6m3PageWriterBegin(&writer, Program, &flash);
    for (unsigned long at = RA6M3_IMAGE_APP_START; at < RA6M3_IMAGE_RESERVED_START; at += 4) {
        Check(Ra6m3PageWriterPut(&writer, at, word), "Full-capacity ordered page stream");
    }
    Check(flash.calls == RA6M3_IMAGE_APP_CAPACITY / 128, "One program per complete page");
    Check(Ra6m3PageWriterFlush(&writer), "Empty flush after full capacity");
    const auto count = flash.calls;
    Check(!Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_RESERVED_START, word), "Reserved block protected");
    Check(!Ra6m3PageWriterFlush(&writer) && flash.calls == count, "Invalid range cannot flush");
    for (const auto address : std::vector<unsigned long>{0, RA6M3_IMAGE_APP_START - 4,
            RA6M3_IMAGE_APP_START + 1, RA6M3_IMAGE_APP_START + 4, 0xFFFFFFFCUL}) {
        Ra6m3PageWriterBegin(&writer, Program, &flash);
        Check(!Ra6m3PageWriterPut(&writer, address, word), "First write ordering/range guard");
        Check(!Ra6m3PageWriterFlush(&writer) && flash.calls == count, "No write after invalid address");
    }
    Ra6m3PageWriterBegin(&writer, Program, &flash);
    Check(Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_APP_START, word), "Stage a partial page");
    Check(Ra6m3PageWriterFlush(&writer), "Final partial page is committed");
    Check(std::equal(word, word + 4, flash.bytes.begin()), "Partial page payload preserved");
    Check(std::all_of(flash.bytes.begin() + 4, flash.bytes.begin() + 128,
                     [](auto byte) { return byte == 0xFF; }), "Only final physical padding is FF");
    const auto afterPartial = flash.calls;
    Check(!Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_APP_START + 4, word),
          "No second program of a partially flushed page");
    Check(flash.calls == afterPartial, "Partial page cannot be reprogrammed");
    Ra6m3PageWriterBegin(&writer, Program, &flash);
    Check(Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_APP_START, word), "Stage before cancel");
    Ra6m3PageWriterCancel(&writer);
    Check(!Ra6m3PageWriterFlush(&writer) && flash.calls == afterPartial, "Cancel never programs");
    Ra6m3PageWriterBegin(&writer, Program, &flash);
    Check(Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_APP_START, word), "Stage before failure");
    flash.fail = true;
    Check(!Ra6m3PageWriterFlush(&writer), "Physical failure reported");
    const auto afterFailure = flash.calls;
    flash.fail = false;
    Check(!Ra6m3PageWriterFlush(&writer) &&
          !Ra6m3PageWriterPut(&writer, RA6M3_IMAGE_APP_START + 4, word) &&
          flash.calls == afterFailure, "Unknown/failed program is never replayed");
}

void ExistingImages(int argc, wchar_t** argv) {
    for (int i = 1; i < argc; ++i) {
        std::ifstream stream(std::filesystem::path(argv[i]), std::ios::binary);
        Check(stream.good(), "Existing image opens");
        std::vector<std::uint8_t> bytes((std::istreambuf_iterator<char>(stream)), {});
        fw::ImageInfo info;
        std::wstring error;
        const auto protocol = unsigned(bytes.at(0x108)) | (unsigned(bytes.at(0x109)) << 8);
        Check(fw::ValidateImage(Profile(protocol), bytes, &info, &error),
              "Packaged image accepted by production parser");
        const bool ra6m3 = std::filesystem::path(argv[i]).filename().wstring().find(L"_RA6M3_") != std::wstring::npos;
        Check((info.policy.irq_abi == RA6M3_IMAGE_IRQ_ABI) == ra6m3,
              "Packaged RA6M3 and legacy ABI identities preserved");
        if (ra6m3) {
            Check(TestRa6m3Vectors(bytes.data(), static_cast<unsigned long>(bytes.size())) == 0,
                  "Actual target BIN passes the MCU vector contract");
        }
        Installed(bytes, Profile(protocol));
        std::wcout << L"PASS unchanged image: " << std::filesystem::path(argv[i]).filename().wstring() << L'\n';
    }
}
}

int wmain(int argc, wchar_t** argv) {
    try {
        Vectors();
        Metadata();
        for (const unsigned protocol : {0x49U, 0x55U, 0x58U}) Installed(Fixture(protocol), Profile(protocol));
        Pages();
        checks += TestRa6m3Template();
        ExistingImages(argc, argv);
        std::cout << "PASS " << checks << " image/page/template checks; synthetic RA6M3 fixtures, hardware NOT RUN.\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "FAIL: " << error.what() << '\n';
        return 1;
    }
}
