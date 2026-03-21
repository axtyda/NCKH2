jest.mock('../models/Payment');
jest.mock('../models/User');
jest.mock('../models/Membership');
jest.mock('../lib/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
}));
jest.mock('../controllers/UserController', () => ({
  grantMembership: jest.fn()
}));
jest.mock('../services/SepayMembershipService', () => ({
  createMembershipPayment: jest.fn()
}));

const Payment = require('../models/Payment');
const User = require('../models/User');
const Membership = require('../models/Membership');
const MembershipController = require('../controllers/MembershipController');

function createRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

describe('MembershipController.verifySepayMembershipPayment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns success and activates membership idempotently when payment succeeded', async () => {
    const req = {
      id: 'req-1',
      user: { id: 'U1', role: 'user' },
      params: { paymentId: 'PAY-001' }
    };
    const res = createRes();

    Payment.findOne.mockResolvedValue({
      payment_id: 'PAY-001',
      user_id: 'U1',
      membership_plan: 'MEM-1',
      status: 'succeeded'
    });

    const mockUser = {
      user_id: 'U1',
      membership_plan: { status: 'no' },
      save: jest.fn().mockResolvedValue(null)
    };

    User.findOne
      .mockResolvedValueOnce(mockUser)
      .mockResolvedValueOnce({
        user_id: 'U1',
        membership_plan: {
          status: 'yes',
          plan: 'MEM-1',
          start_date: new Date('2026-01-01T00:00:00.000Z')
        }
      });

    Membership.findById.mockResolvedValue({
      _id: 'MEM-1',
      stat: { duration: 1 }
    });

    await MembershipController.verifySepayMembershipPayment(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.paymentStatus).toBe('success');
    expect(res.body.data.membershipStatus).toBe('active');
    expect(mockUser.save).toHaveBeenCalled();
  });

  test('returns pending status without activation when payment still pending', async () => {
    const req = {
      id: 'req-2',
      user: { id: 'U1', role: 'user' },
      params: { paymentId: 'PAY-002' }
    };
    const res = createRes();

    Payment.findOne.mockResolvedValue({
      payment_id: 'PAY-002',
      user_id: 'U1',
      membership_plan: 'MEM-2',
      status: 'pending'
    });

    User.findOne.mockResolvedValue({
      user_id: 'U1',
      membership_plan: { status: 'no' }
    });

    Membership.findById.mockResolvedValue({ _id: 'MEM-2', stat: { duration: 1 } });

    await MembershipController.verifySepayMembershipPayment(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.paymentStatus).toBe('pending');
    expect(res.body.data.membershipStatus).toBe('inactive');
  });
});

