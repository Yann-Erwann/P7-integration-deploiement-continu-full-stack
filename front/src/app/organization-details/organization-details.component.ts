import { DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { FormAction } from '../form-action';
import { Organization, OrganizationService } from '../organization.service';

@Component({
  selector: 'app-organization-details',
  standalone: true,
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './organization-details.component.html',
  styleUrl: './organization-details.component.css'
})
export class OrganizationDetailsComponent implements OnInit {
  org: Organization = { name: '', createdAt: new Date(), persons: [] };
  isNew = false;
  loadFailed = false;
  readonly action = new FormAction();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly organizationService: OrganizationService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('orgId');
    this.isNew = id === 'new';
    if (this.isNew) return;

    if (!id || !/^\d+$/.test(id)) {
      this.loadFailed = true;
      return;
    }
    this.organizationService.fetchById(Number(id))
      .then(org => this.org = org)
      .catch(() => this.loadFailed = true);
  }

  saveOrg() {
    return this.action.run('Unable to save the organization.', async () => {
      this.org = await this.organizationService.save({ ...this.org });
      if (this.isNew) {
        this.isNew = false;
        await this.router.navigate(['organizations', this.org.id]);
      }
    });
  }

  deleteOrg() {
    const id = this.org.id;
    if (id === undefined) return;
    return this.action.run('Unable to delete the organization.', async () => {
      await this.organizationService.deleteById(id);
      await this.router.navigate(['']);
    });
  }
}
