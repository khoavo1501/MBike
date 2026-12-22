import { products } from '../../data/products.js'
import { mockRepository } from '../../services/mock/repository.js'

const money=(value)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(value)
const wait=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms))

export const chatbotService={
  async reply({message,user}){
    await wait(650+Math.random()*450)
    const text=message.trim().toLowerCase()
    if(text.includes('[fail]'))throw new Error('Không thể kết nối trợ lý lúc này. Vui lòng thử lại.')
    if(/đơn hàng|mã đơn|tra cứu đơn|đơn của tôi/.test(text)){
      if(!user)return 'Bạn vui lòng đăng nhập để tra cứu đơn hàng của mình nhé.'
      const orders=mockRepository.getOrders().filter((order)=>order.customer?.email===user.email||order.customer?.id===user.id)
      return orders.length?`Tôi tìm thấy ${orders.length} đơn hàng của bạn:\n${orders.slice(0,5).map((order)=>`${order.id} · ${order.status}`).join('\n')}`:'Tôi chưa tìm thấy đơn hàng nào gắn với tài khoản này.'
    }
    if(/bảo hành|bảo dưỡng|đổi trả|đổi hàng|vận chuyển|giao hàng|thanh toán|đặt hàng/.test(text)){
      if(/bảo hành|bảo dưỡng/.test(text))return 'MBike hỗ trợ bảo dưỡng miễn phí 12 tháng. Chính sách bảo hành cụ thể tùy theo từng dòng xe; bạn có thể gửi tên xe để tôi tra cứu thêm.'
      if(/đổi trả|đổi hàng/.test(text))return 'Bạn có thể liên hệ MBike trong vòng 7 ngày kể từ khi nhận xe để được hướng dẫn đổi trả. Xe cần còn nguyên trạng và có hóa đơn mua hàng.'
      if(/vận chuyển|giao hàng/.test(text))return 'MBike miễn phí giao hàng cho đơn từ 5.000.000₫. Nhân viên sẽ xác nhận lịch giao sau khi bạn đặt hàng.'
      return 'Bạn chọn xe, thêm vào giỏ hàng rồi vào Thanh toán để điền địa chỉ và chọn phương thức thanh toán. Bản demo hiện hỗ trợ COD và mô phỏng thanh toán thẻ.'
    }
    const budgetMatch=text.match(/(?:dưới|tầm|ngân sách|budget)\s*(\d+(?:[.,]\d+)?)\s*(triệu|tr|m)?/)
    const budget=budgetMatch?Number(budgetMatch[1].replace(',','.'))*(budgetMatch[2]?1_000_000:1):null
    const type=['mountain','road','gravel','hybrid'].find((item)=>text.includes(item))
    const filtered=products.filter((product)=>(!type||product.type.toLowerCase()===type)&&(!budget||product.price<=budget)).slice(0,3)
    const matched=products.filter((product)=>text.includes(product.name.toLowerCase())||text.includes(product.brand.toLowerCase())).slice(0,3)
    const suggestions=matched.length?matched:filtered
    if(suggestions.length)return `Tôi gợi ý bạn tham khảo:\n${suggestions.map((product)=>`• ${product.name} — ${money(product.price)}`).join('\n')}\nBạn cho tôi biết cung đường thường đi và ngân sách để tư vấn sát hơn nhé.`
    return 'Tôi có thể tư vấn xe theo nhu cầu và ngân sách, tìm thông tin sản phẩm, giải đáp bảo hành/vận chuyển/đổi trả, hướng dẫn đặt hàng hoặc tra cứu đơn hàng cho khách đã đăng nhập. Bạn đang cần hỗ trợ nội dung nào?'
  },
}
