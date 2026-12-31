// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.8. Local PDFKit text extraction from a previously checked, bounded data stream.
import Foundation
import PDFKit
let bytes=FileHandle.standardInput.readDataToEndOfFile()
guard bytes.count <= 8388608, let pdf=PDFDocument(data:bytes), !pdf.isLocked else {exit(2)}
var lines=[String](),remaining=130000,partial=pdf.pageCount>32
for i in 0..<min(32,pdf.pageCount){
    guard remaining>0 else {partial=true;break}
    guard let raw=pdf.page(at:i)?.string, !raw.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else {partial=true;continue}
    if raw.count>remaining {partial=true}
    let part=String(raw.prefix(remaining))
    lines.append("[Page \(i+1)]\n"+part)
    remaining-=part.count
}
if lines.isEmpty {exit(3)}
let payload:[String:Any]=["text":lines.joined(separator:"\n"),"partial":partial]
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject:payload))
