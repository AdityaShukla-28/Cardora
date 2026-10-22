const mongoose = require('mongoose');

async function testTransaction() {
  await mongoose.connect('mongodb://127.0.0.1:27017/cardora_test');
  try {
    const session = await mongoose.startSession();
    session.startTransaction();
    console.log('Transactions are supported!');
    await session.abortTransaction();
    session.endSession();
  } catch (err) {
    console.error('Transactions not supported:', err.message);
  } finally {
    await mongoose.disconnect();
  }
}
testTransaction();
