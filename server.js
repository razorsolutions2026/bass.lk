const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('✅ MongoDB Database එකට සාර්ථකව සම්බන්ධ විය!'))
    .catch((err) => console.error('❌ Database එකට සම්බන්ධ වීමේදී දෝෂයක්:', err));

// 2. දත්ත ගබඩා කරන ආකෘතිය (Schema)
const technicianSchema = new mongoose.Schema({
    id: Number,
    nameEn: String,
    nameSi: String,
    categoryEn: String,
    categorySi: String,
    locationEn: String,
    locationSi: String,
    age: String,           
    phone: { type: String, required: true, unique: true }, 
    nic: String,           
    description: String,   
    profilePic: String,    
    nicFrontPic: String,        
    nicBackPic: String,
    
    bankDetails: String,
    bankProofPic: String,

    // 🔴 අලුත්: Live Location එක සඳහා GeoJSON
    locationCoordinates: {
        type: { type: String, enum: ['Point'], default: 'Point' },
        coordinates: { type: [Number], default: [0, 0] } // [longitude, latitude]
    },

    rating: { type: Number, default: 5.0 }, 
    jobs: { type: Number, default: 0 },
    status: { type: String, default: 'pending' } 
});

// දුර ගණනය කිරීමට Geospatial Index එකක් සෑදීම
technicianSchema.index({ locationCoordinates: "2dsphere" });

const Worker = mongoose.model('Worker', technicianSchema);

const jobSchema = new mongoose.Schema({
    customerName: String,
    customerPhone: String,
    category: String,
    location: String,
    description: String,
    media: [{ type: String }], 
    paymentMode: { type: String, default: 'Cash' },

    // 🔴 අලුත්: Job එකේ Location එක සඳහා GeoJSON
    locationCoordinates: {
        type: { type: String, enum: ['Point'], default: 'Point' },
        coordinates: { type: [Number], default: [0, 0] } // [longitude, latitude]
    },

    status: { type: String, default: 'pending' }, 
    taskerId: { type: String, default: null },
    rating: { type: Number, default: 0 }, 
    review: { type: String, default: "" },
    quotationRequested: { type: Boolean, default: false },
    quotationAmount: { type: Number, default: 0 },
    quotationStatus: { type: String, default: 'none' }, 
    createdAt: { type: Date, default: Date.now }
});

// දුර ගණනය කිරීමට Geospatial Index එකක් සෑදීම
jobSchema.index({ locationCoordinates: "2dsphere" });

const Job = mongoose.model('Job', jobSchema);

// ==========================================
// CHAT SYSTEM (Messages) Schema & APIs
// ==========================================
const messageSchema = new mongoose.Schema({
    jobId: String,
    senderId: String, 
    senderModel: String,
    text: String,
    createdAt: { type: Date, default: Date.now }
});
const Message = mongoose.model('Message', messageSchema);

app.get('/api/jobs/:id/messages', async (req, res) => {
    try {
        const messages = await Message.find({ jobId: req.params.id }).sort({ createdAt: 1 });
        res.json(messages);
    } catch (error) { res.status(500).json({ message: "Error fetching messages" }); }
});

app.post('/api/jobs/:id/messages', async (req, res) => {
    try {
        const newMessage = new Message({ jobId: req.params.id, ...req.body });
        await newMessage.save();
        res.status(201).json(newMessage);
    } catch (error) { res.status(500).json({ message: "Error sending message" }); }
});

// ==========================================
// CUSTOMER Schema & APIs 
// ==========================================
const customerSchema = new mongoose.Schema({
    name: String,
    phone: { type: String, required: true, unique: true },
    location: String,
    createdAt: { type: Date, default: Date.now }
});
const Customer = mongoose.model('Customer', customerSchema);

app.post('/api/customers/signup', async (req, res) => {
    try {
        const existing = await Customer.findOne({ phone: req.body.phone });
        if(existing) return res.status(400).json({ message: "Phone number already registered!" });
        
        const newCustomer = new Customer(req.body);
        await newCustomer.save();
        res.status(201).json(newCustomer);
    } catch (error) { res.status(500).json({ message: "Error saving customer" }); }
});

app.get('/api/customers/:phone', async (req, res) => {
    try {
        const customer = await Customer.findOne({ phone: req.params.phone });
        if (!customer) return res.status(404).json({ message: "Customer not found" });
        res.json(customer);
    } catch (error) { res.status(500).json({ message: "Error fetching customer" }); }
});

// ==========================================
// WORKER API
// ==========================================
app.get('/api/technicians', async (req, res) => {
    try { res.json(await Worker.find()); } 
    catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

app.post('/api/technicians', async (req, res) => {
    try {
        const existingTasker = await Worker.findOne({ phone: req.body.phone });
        if(existingTasker) return res.status(400).json({ message: "Phone number already registered!" });

        const count = await Worker.countDocuments();
        const newId = count > 0 ? (await Worker.findOne().sort('-id')).id + 1 : 1;
        const newTechnician = new Worker({ ...req.body, id: newId });
        await newTechnician.save();
        res.status(201).json({ message: "සාර්ථකයි!", technician: newTechnician });
    } catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

app.get('/api/technicians/:id', async (req, res) => {
    try {
        let query = req.params.id.length === 24 ? { _id: req.params.id } : { id: Number(req.params.id) };
        const worker = await Worker.findOne(query);
        if (!worker) return res.status(404).json({ message: "Worker not found" });
        res.json(worker);
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

app.put('/api/technicians/:id', async (req, res) => {
    try {
        let query = req.params.id.length === 24 ? { _id: req.params.id } : { id: Number(req.params.id) };
        const updatedWorker = await Worker.findOneAndUpdate(query, { $set: req.body }, { new: true });
        res.json({ message: "සාර්ථකයි!", worker: updatedWorker });
    } catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

// ==========================================
// ADMIN API 
// ==========================================
app.get('/api/admin/taskers/pending', async (req, res) => {
    try { res.json(await Worker.find({ status: 'pending' }).sort({ _id: -1 })); } 
    catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

app.get('/api/admin/taskers/all', async (req, res) => {
    try { res.json(await Worker.find().sort({ _id: -1 })); } 
    catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

// 🔴 Admin Panel eka sathi add kelele navin API - Customers
app.get('/api/admin/customers/all', async (req, res) => {
    try { res.json(await Customer.find().sort({ _id: -1 })); } 
    catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

// 🔴 Admin Panel eka sathi add kelele navin API - Jobs
app.get('/api/admin/jobs/all', async (req, res) => {
    try {
        const jobs = await Job.find().sort({ _id: -1 });
        const jobsWithDetails = await Promise.all(jobs.map(async (job) => {
            let taskerName = "N/A";
            if (job.taskerId && job.taskerId !== "undefined" && job.taskerId !== "null") {
                try {
                    let query = String(job.taskerId).length === 24 ? { _id: job.taskerId } : { id: Number(job.taskerId) };
                    const t = await Worker.findOne(query);
                    if(t) taskerName = t.nameEn;
                } catch(e) {}
            }
            return { ...job._doc, taskerName };
        }));
        res.json(jobsWithDetails);
    } 
    catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

app.put('/api/admin/taskers/:id/update-status', async (req, res) => {
    try {
        const workerId = req.params.id;
        let query = workerId.length === 24 ? { _id: workerId } : { id: Number(workerId) };
        const updatedWorker = await Worker.findOneAndUpdate(query, { status: req.body.newStatus }, { new: true });
        res.json({ message: "සාර්ථකයි!", worker: updatedWorker });
    } catch (error) { res.status(500).json({ message: "දෝෂයක්!" }); }
});

app.get('/api/admin/clear-database', async (req, res) => {
    try {
        // ඔක්කොම ඩේටා මකන්න මේ ටික පාවිච්චි වෙනවා
        await Worker.deleteMany({}); 
        await Job.deleteMany({});
        await Customer.deleteMany({}); // අලුතින් දැම්මේ: Customers ලව මකන්න
        await Message.deleteMany({});  // අලුතින් දැම්මේ: පරණ මැසේජ් ටික මකන්න

        res.send(`<h1 style="color:red; text-align:center; padding:50px;">Database සම්පූර්ණයෙන්ම Cleared!</h1>`);
    } catch (error) { 
        res.status(500).send("Error"); 
    }
});

// Admin Panel එකෙන් Tasker ව Delete කිරීම
app.delete('/api/admin/taskers/:id', async (req, res) => {
    try {
        const workerId = req.params.id;
        let query = workerId.length === 24 ? { _id: workerId } : { id: Number(workerId) };
        await Worker.findOneAndDelete(query);
        res.json({ message: "Tasker deleted successfully" });
    } catch (error) { res.status(500).json({ message: "Error deleting tasker" }); }
});

// Admin Panel එකෙන් Customer ව Delete කිරීම
app.delete('/api/admin/customers/:id', async (req, res) => {
    try {
        await Customer.findByIdAndDelete(req.params.id);
        res.json({ message: "Customer deleted successfully" });
    } catch (error) { res.status(500).json({ message: "Error deleting customer" }); }
});

// ==========================================
// JOBS API
// ==========================================
app.post('/api/jobs', async (req, res) => {
    try {
        let coords = [0, 0];
        // 🔴 අලුත්: Customer App එකෙන් එන "lat, lng" ලොකේෂන් එක වෙන් කර ගැනීම
        if (req.body.location && req.body.location.includes(',')) {
            const parts = req.body.location.split(',');
            const lat = parseFloat(parts[0].trim());
            const lng = parseFloat(parts[1].trim());
            if (!isNaN(lat) && !isNaN(lng)) {
                coords = [lng, lat]; // GeoJSON Format: [longitude, latitude]
            }
        }

        const newJob = new Job({ 
            ...req.body, 
            status: 'pending',
            locationCoordinates: { type: 'Point', coordinates: coords }
        });
        await newJob.save();
        res.status(201).json(newJob);
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

app.get('/api/jobs/pending', async (req, res) => {
    try {
        const { lat, lng, category } = req.query;
        let query = { status: 'pending' };

        // 🔴 අලුත්: Tasker ගේ ලොකේෂන් එකයි කැටගරි එකයි ආවොත් 20km ඇතුළත ඒවා විතරක් ෆිල්ටර් කරනවා
        if (lat && lng && category) {
            // කැටගරි එක කමා (,) වලින් වෙන් කරලා Array එකක් කරනවා (බාස්ගේ ජොබ්ස් කීපයක් තියෙන්න පුළුවන් නිසා)
            const catArray = category.split(',').map(c => c.trim());
            query.category = { $in: catArray };
            
            // කිලෝමීටර් 20 රේඩියස් එක
            query.locationCoordinates = {
                $near: {
                    $geometry: {
                        type: "Point",
                        coordinates: [parseFloat(lng), parseFloat(lat)]
                    },
                    $maxDistance: 20000 // මීටර් 20,000 = කිලෝමීටර් 20
                }
            };
        }

        res.json(await Job.find(query).sort({ _id: -1 })); 
    } 
    catch (error) { res.status(500).json({ message: "Error" }); }
});

app.put('/api/jobs/:id/accept', async (req, res) => {
    try {
        const updatedJob = await Job.findByIdAndUpdate(
            req.params.id,
            { status: 'accepted', taskerId: req.body.taskerId }, 
            { new: true }
        );
        res.json({ message: "Job accepted", job: updatedJob });
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

app.get('/api/jobs/customer/:phone', async (req, res) => {
    try {
        const jobs = await Job.find({ customerPhone: req.params.phone }).sort({ _id: -1 });
        const jobsWithTaskers = await Promise.all(jobs.map(async (job) => {
            let taskerData = null;
            if (job.taskerId && job.taskerId !== "undefined" && job.taskerId !== "null") {
                try {
                    let query = String(job.taskerId).length === 24 ? { _id: job.taskerId } : { id: Number(job.taskerId) };
                    taskerData = await Worker.findOne(query);
                } catch(e) {}
            }
            return { ...(job._doc || job), tasker: taskerData };
        }));
        res.json(jobsWithTaskers);
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

app.get('/api/jobs/tasker/:taskerId/active', async (req, res) => {
    try {
        const activeJobs = await Job.find({ 
            taskerId: req.params.taskerId, 
            status: { $in: ['accepted', 'contacted', 'on_the_way', 'arrived'] } 
        }).sort({ _id: -1 });
        res.json(activeJobs);
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

app.get('/api/jobs/tasker/:taskerId/completed', async (req, res) => {
    try {
        const completedJobs = await Job.find({ 
            taskerId: req.params.taskerId, 
            status: 'completed' 
        }).sort({ _id: -1 });
        res.json(completedJobs);
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

app.put('/api/jobs/:id/status', async (req, res) => {
    try {
        const { status } = req.body;
        const updatedJob = await Job.findByIdAndUpdate(req.params.id, { status: status }, { new: true });
        res.json({ message: `Status updated`, job: updatedJob });
    } catch (error) { res.status(500).json({ message: "Error updating status" }); }
});

app.put('/api/jobs/:id/tasker-cancel', async (req, res) => {
    try {
        const updatedJob = await Job.findByIdAndUpdate(req.params.id, { status: 'pending', taskerId: null }, { new: true });
        res.json({ message: "Job cancelled by tasker", job: updatedJob });
    } catch (error) { res.status(500).json({ message: "Error cancelling job" }); }
});

app.delete('/api/jobs/:id', async (req, res) => {
    try {
        const deletedJob = await Job.findByIdAndDelete(req.params.id);
        if (!deletedJob) return res.status(404).json({ message: "රැකියාව සොයාගත නොහැක!" });
        res.json({ message: "ඉල්ලීම සාර්ථකව අවලංගු කරන ලදී!" });
    } catch (error) { res.status(500).json({ message: "අවලංගු කිරීමේ දෝෂයක්!" }); }
});

// 🔴 අලුත් REVIEW API එක (මෙතනින් තමයි Rating එක සේව් වෙලා බාස්ගේ රේටින්ග් එක අප්ඩේට් වෙන්නේ)
app.put('/api/jobs/:id/review', async (req, res) => {
    try {
        const { rating, review } = req.body;
        const job = await Job.findByIdAndUpdate(req.params.id, { rating, review }, { new: true });
        
        if (job.taskerId) {
            let query = String(job.taskerId).length === 24 ? { _id: job.taskerId } : { id: Number(job.taskerId) };
            const tasker = await Worker.findOne(query);
            if (tasker) {
                // බාස්ගේ සාමාන්‍ය Rating එක හදනවා
                const currentTotal = tasker.rating * tasker.jobs;
                tasker.jobs += 1;
                tasker.rating = (currentTotal + rating) / tasker.jobs;
                await tasker.save();
            }
        }
        res.json({ message: "Review submitted successfully", job });
    } catch (error) {
        res.status(500).json({ message: "Error submitting review" });
    }
});

// ==========================================
// 🔴 QUOTATION APIs
// ==========================================

// 1. Quotation Request කිරීම (Customer පාවිච්චි කරන)
app.put('/api/jobs/:id/request-quotation', async (req, res) => {
    try {
        const updatedJob = await Job.findByIdAndUpdate(
            req.params.id, 
            { quotationRequested: true, quotationStatus: 'requested' }, 
            { new: true }
        );
        res.json({ message: "Quotation requested", job: updatedJob });
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

// 2. Quotation එක යැවීම (Tasker පාවිච්චි කරන)
app.put('/api/jobs/:id/send-quotation', async (req, res) => {
    try {
        const { amount } = req.body;
        const updatedJob = await Job.findByIdAndUpdate(
            req.params.id, 
            { quotationAmount: amount, quotationStatus: 'sent' }, 
            { new: true }
        );
        res.json({ message: "Quotation sent", job: updatedJob });
    } catch (error) { res.status(500).json({ message: "Error" }); }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server is running on port: ${PORT}`));