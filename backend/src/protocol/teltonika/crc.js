/**
 * CRC-16/IBM (reflected CRC-16) implementation for Teltonika Codec 8/8E.
 *
 * Polynomial: 0x8005 (reflected: 0xA001)
 * Init:       0x0000
 * Input/Output reflected.
 *
 * In the AVL packet the CRC covers bytes from Codec ID through Number of Data 2.
 * The 4-byte CRC field in the packet has the first 2 bytes always 0x0000;
 * only the last 2 bytes carry the actual CRC value.
 */

function crc16ibm(buffer) {
  let crc = 0;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xa001) : (crc >>> 1);
    }
  }
  return crc & 0xffff;
}

module.exports = { crc16ibm };
