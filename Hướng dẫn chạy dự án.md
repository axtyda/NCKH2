Những thứ cần cài đặt trên máy trước khi chạy: 

- Nodejs phiên bản 18+

- MongoDB

- Python phiên bản 3.9+

Các bước chạy dự án:

1. Chạy Backend:

Chạy lần lượt các lệnh:

  cd backend

  npm install

copy file .env.example và đổi tên thành .env

2. Tạo data mẫu 

Cũng trong thư mục backend ở terminal, chạy lần lượt 2 lệnh:

  node scripts/seedAccounts.js

  node scripts/seedDemoData.js

Sau khi chạy xong sẽ có 2 tài khoản admin và staff (tạm thời đều có toàn quyền) với thông tin lần lượt là:
TK1:

  username: admin 

  password: admin

TK2:

  username: staff

  password: staff

3. Chạy server 

  npm start

4. Chạy Frontend:

  cd frontend

  npm install

  npm start

Đăng nhập với thông tin 2 tài khoản đã tạo

5. Chạy dịch vụ nhận diện biển số (Optional):

  cd alpr-service

  python -m venv venv

  venv\Scripts\activate

  pip install -r requirements.txt

6. Khởi động dịch vụ nhận diện biển số:

  python app.py


